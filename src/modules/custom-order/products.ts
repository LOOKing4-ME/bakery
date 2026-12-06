import type { District, EventType, Product } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { formatMnt } from "@/lib/money";
import { consumeRateLimit } from "@/lib/rate-limit";
import { type Result, err, ok } from "@/lib/result";
import { ubMonthDayTime } from "@/lib/ub-time";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { getOwnedBakery } from "@/modules/identity/bakery";
import { notifyBakeryOwner, notifyUser } from "@/modules/notifications/notify";
import { getFulfillment } from "@/modules/storefront/fulfillment";
import { DISTRICT_CODES, EVENT_TYPE_CODES } from "@/modules/storefront/labels";
import { listProducts } from "@/modules/storefront/products";
import { getPublicBakery } from "@/modules/storefront/public";
import { type Viewer, loadOrderFor } from "./access";
import { type CreateOrderError, ORDER_LIMITS, calendarDay, insertWithFreshCode, optional } from "./create";
import { PRODUCT_ORDER_LIMITS } from "./limits";
import { DEPOSIT_WINDOW_HOURS, depositFor, earliestDate, ubToday } from "./rules";
import { transition } from "./state";

export { PRODUCT_ORDER_LIMITS };

export type CreateProductOrderError = CreateOrderError | "NO_ITEMS" | "PRODUCT_UNAVAILABLE";

const productOrderInput = z.object({
  items: z
    .array(z.object({ productId: z.string().min(1).max(64), qty: z.coerce.number().int().min(1).max(PRODUCT_ORDER_LIMITS.maxQty) }))
    .max(PRODUCT_ORDER_LIMITS.maxLines)
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, "duplicate product"),
  eventDate: calendarDay,
  eventType: optional<EventType>(EVENT_TYPE_CODES),
  fulfillment: z.enum(["pickup", "delivery"]),
  district: optional<District>(DISTRICT_CODES),
  address: z.string().trim().max(ORDER_LIMITS.address).default(""),
  note: z.string().trim().max(ORDER_LIMITS.note).default(""),
});

const DAY_MS = 86_400_000;

/**
 * A customer's order of ready-made products from one approved bakery. Only products the bakery
 * still offers; names and prices are taken from the database and kept on the order as `OrderItem`s.
 * The day must leave the slowest chosen product its lead days. Prices are fixed, so there is no request
 * or acceptance: the order waits for the whole amount (items + delivery) to be paid at once, kept as a
 * 100% `Quote` so payments read it like any deposit. The тогооч hears of it once it is paid.
 */
export async function createProductOrder(
  customerId: string,
  slug: string,
  input: unknown,
  now: Date = new Date(),
): Promise<Result<{ code: string }, CreateProductOrderError>> {
  const parsed = productOrderInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const req = parsed.data;
  if (req.items.length === 0) return err("NO_ITEMS");

  const bakery = await getPublicBakery(slug);
  if (!bakery) return err("NOT_FOUND");
  if ((await getOwnedBakery(customerId))?.id === bakery.id) return err("OWN_BAKERY");

  const offered = new Map((await listProducts(bakery.id, { availableOnly: true })).map((p) => [p.id, p]));
  const lines: { product: Product; qty: number }[] = [];
  for (const { productId, qty } of req.items) {
    const product = offered.get(productId);
    if (!product) return err("PRODUCT_UNAVAILABLE");
    lines.push({ product, qty });
  }

  const leadDays = Math.max(...lines.map((l) => l.product.leadDays));
  if (req.eventDate < earliestDate(now, leadDays)) return err("DATE_TOO_EARLY");
  if (req.eventDate.getTime() > ubToday(now).getTime() + ORDER_LIMITS.maxDaysAhead * DAY_MS) return err("DATE_TOO_LATE");

  const handover = await getFulfillment(bakery.id);
  const delivery = req.fulfillment === "delivery";
  if (delivery) {
    if (!handover.delivery.enabled) return err("DELIVERY_UNAVAILABLE");
    if (!req.district || !handover.delivery.districts.includes(req.district)) return err("DISTRICT_NOT_SERVED");
    if (!req.address) return err("ADDRESS_REQUIRED");
  } else if (!handover.pickup.enabled) {
    return err("PICKUP_UNAVAILABLE");
  }

  // Shares the custom-request budget: one customer, one hourly limit on new orders.
  const limit = await consumeRateLimit(`order:create:${customerId}`, ORDER_LIMITS.perHour, 3600, now);
  if (!limit.allowed) return err("RATE_LIMITED");

  const subtotal = lines.reduce((s, l) => s + l.product.price * l.qty, 0);
  const deliveryFee = delivery ? handover.delivery.fee : 0;
  const total = subtotal + deliveryFee;
  const depositDueAt = new Date(now.getTime() + DEPOSIT_WINDOW_HOURS * 3_600_000);

  const code = await insertWithFreshCode((code) =>
    db.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          code,
          bakeryId: bakery.id,
          customerId,
          kind: "products",
          status: "awaiting_deposit",
          depositDueAt,
          eventDate: req.eventDate,
          eventType: req.eventType,
          fulfillment: req.fulfillment,
          district: delivery ? req.district : null,
          address: delivery ? req.address : null,
          deliveryFee,
          note: req.note,
          items: {
            create: lines.map(({ product, qty }) => ({ productId: product.id, name: product.name, unitPrice: product.price, qty })),
          },
        },
      });
      const quote = await tx.quote.create({
        data: { orderId: order.id, cakePrice: subtotal, deliveryFee, total, depositPercent: 100, deposit: total, createdAt: now },
      });
      await tx.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
      await tx.orderEvent.create({ data: { orderId: order.id, from: null, to: "awaiting_deposit", actorId: customerId, at: now } });
    }),
  );
  return ok({ code });
}

export type AcceptProductsError = "NOT_FOUND" | "INVALID_TRANSITION" | "CONFLICT";

/**
 * The тогооч takes a product order. Prices are fixed, so there is no quote round: the order goes straight
 * to awaiting deposit, and its amounts (items as snapshotted + delivery, deposit at today's share) are
 * kept as a `Quote` row like a custom cake's, so both kinds read their deposit the same way.
 */
export async function acceptProducts(
  viewer: Viewer,
  code: string,
  now: Date = new Date(),
): Promise<Result<{ depositDueAt: Date }, AcceptProductsError>> {
  const loaded = await loadOrderFor(viewer, code, now);
  if (loaded?.as !== "baker") return err("NOT_FOUND");
  const order = loaded.order;
  const t = transition(order, "baker", "acceptProducts", now);
  if (!t.ok) return err("INVALID_TRANSITION");
  const depositDueAt = t.value.depositDueAt!;

  const subtotal = order.items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const total = subtotal + order.deliveryFee;
  const { depositPercent } = await getFulfillment(order.bakeryId);
  const deposit = depositFor(total, depositPercent);

  const changed = await db.$transaction(async (tx) => {
    // Claim the row before inserting the quote (see sendQuote): a concurrent cancel or decline wins or waits.
    const { count } = await tx.order.updateMany({
      where: { id: order.id, kind: "products", status: "requested" },
      data: { status: "awaiting_deposit", depositDueAt },
    });
    if (count === 0) return false;
    const quote = await tx.quote.create({
      data: { orderId: order.id, cakePrice: subtotal, deliveryFee: order.deliveryFee, total, depositPercent, deposit, createdAt: now },
    });
    await tx.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
    await tx.orderEvent.create({ data: { orderId: order.id, from: "requested", to: "awaiting_deposit", actorId: viewer.id, at: now } });
    return true;
  });
  if (!changed) return err("CONFLICT");

  const amount = formatMnt(deposit);
  await notifyUser(
    order.customerId,
    `${order.bakery.name}: ${order.code} захиалгыг хүлээж авлаа. Урьдчилгаа ${amount}-ийг ${ubMonthDayTime(depositDueAt)}-аас өмнө төлнө үү.`,
    `/orders/${order.code}`,
  );
  await notifyBakeryOwner(order.bakeryId, `${order.code} захиалгыг хүлээж авлаа. Урьдчилгаа ${amount} хүлээж байна.`, `/dashboard/orders/${order.code}`);
  return ok({ depositDueAt });
}
