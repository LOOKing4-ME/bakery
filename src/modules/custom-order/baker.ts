import type { OrderKind, OrderStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { formatMnt } from "@/lib/money";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { notifyUser } from "@/modules/notifications/notify";
import { getFulfillment } from "@/modules/storefront/fulfillment";
import { type Viewer, loadOrderFor } from "./access";
import { unreadByOrder } from "./chat";
import { expireDueOrders } from "./expiry";
import { depositFor } from "./rules";
import { transition } from "./state";

export const QUOTE_LIMITS = { maxPrice: 100_000_000, note: 500, reasonMin: 5, reasonMax: 500 } as const;

export type BakerOrderError = "NOT_FOUND" | "INVALID_INPUT" | "NOTE_REQUIRED" | "INVALID_TRANSITION" | "CONFLICT";

/** Inbox tabs: Шинэ · Санал илгээсэн · Урьдчилгаа хүлээж буй · Хийж байна · Бэлэн · Хаагдсан. Every status is in exactly one. */
export const INBOX_TABS = {
  new: ["requested"],
  quoted: ["quoted"],
  awaiting: ["awaiting_deposit"],
  making: ["in_progress"],
  ready: ["awaiting_balance", "ready"],
  closed: ["handed_over", "declined", "cancelled", "expired"],
} as const satisfies Record<string, readonly OrderStatus[]>;
export type InboxTab = keyof typeof INBOX_TABS;

export type BakerOrderRow = {
  code: string;
  kind: OrderKind;
  status: OrderStatus;
  eventDate: Date;
  customerName: string;
  /** The customer's profile photo (public image store), if they set one. */
  customerAvatar: string | null;
  total: number;
  /** Chat messages from the customer the viewing тогооч has not read. */
  unread: number;
};

const estimateTotal = (estimate: unknown) =>
  estimate && typeof estimate === "object" && "total" in estimate && typeof estimate.total === "number" ? estimate.total : null;

/** One tab of the тогооч's inbox. Open tabs show the nearest event first; closed ones the latest first. */
export async function listBakeryOrders(bakeryId: string, tab: InboxTab, now: Date = new Date(), readerId?: string): Promise<BakerOrderRow[]> {
  await expireDueOrders({ bakeryId }, now);
  const orders = await db.order.findMany({
    where: { bakeryId, status: { in: [...INBOX_TABS[tab]] } },
    orderBy: [{ eventDate: tab === "closed" ? "desc" : "asc" }, { createdAt: "asc" }],
    take: 200,
    select: {
      id: true,
      code: true,
      kind: true,
      status: true,
      eventDate: true,
      estimate: true,
      customer: { select: { name: true, avatarKey: true } },
      currentQuote: { select: { total: true } },
      items: { select: { unitPrice: true, qty: true } },
    },
  });
  const unread = readerId ? await unreadByOrder(readerId, orders.map((o) => o.id)) : new Map<string, number>();
  return orders.map((o) => ({
    code: o.code,
    unread: unread.get(o.id) ?? 0,
    kind: o.kind,
    status: o.status,
    eventDate: o.eventDate,
    customerName: o.customer.name,
    customerAvatar: o.customer.avatarKey,
    total: o.currentQuote?.total ?? estimateTotal(o.estimate) ?? o.items.reduce((s, i) => s + i.unitPrice * i.qty, 0),
  }));
}

/** How many orders each inbox tab holds (the dashboard shows the "new" count). */
export async function bakeryOrderCounts(bakeryId: string, now: Date = new Date()): Promise<Record<InboxTab, number>> {
  await expireDueOrders({ bakeryId }, now);
  const groups = await db.order.groupBy({ by: ["status"], where: { bakeryId }, _count: { _all: true } });
  const counts: Record<InboxTab, number> = { new: 0, quoted: 0, awaiting: 0, making: 0, ready: 0, closed: 0 };
  for (const g of groups) {
    const tab = (Object.keys(INBOX_TABS) as InboxTab[]).find((t) => (INBOX_TABS[t] as readonly OrderStatus[]).includes(g.status));
    if (tab) counts[tab] += g._count._all;
  }
  return counts;
}

const quoteInput = z.object({
  cakePrice: z
    .string()
    .trim()
    .regex(/^\d{1,9}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(QUOTE_LIMITS.maxPrice)),
  note: z.string().trim().max(QUOTE_LIMITS.note).default(""),
});

class Conflict extends Error {}

/** The order if the viewer owns its bakery; NOT_FOUND otherwise (never "forbidden"). Due orders expire here. */
async function ownOrder(viewer: Viewer, code: string, now: Date) {
  const loaded = await loadOrderFor(viewer, code, now);
  return loaded?.as === "baker" ? loaded.order : null;
}

/**
 * The тогооч's price for a custom cake (first quote, or a re-quote before the customer accepts).
 * A price other than the calculator estimate needs a note. Delivery comes from the order's snapshot and
 * the deposit share from the bakery's current setting. The new quote becomes the current one; old ones stay.
 */
export async function sendQuote(
  viewer: Viewer,
  code: string,
  input: unknown,
  now: Date = new Date(),
): Promise<Result<{ quoteId: string }, BakerOrderError>> {
  const order = await ownOrder(viewer, code, now);
  if (!order) return err("NOT_FOUND");
  const parsed = quoteInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { cakePrice, note } = parsed.data;

  const t = transition(order, "baker", order.status === "quoted" ? "requote" : "quote", now);
  if (!t.ok) return err("INVALID_TRANSITION");
  if (cakePrice !== estimateTotal(order.estimate) && !note) return err("NOTE_REQUIRED");

  const { depositPercent } = await getFulfillment(order.bakeryId);
  const total = cakePrice + order.deliveryFee;
  const deposit = depositFor(total, depositPercent);

  let quoteId: string;
  try {
    quoteId = await db.$transaction(async (tx) => {
      // Claim the order row first, and only if nothing changed since we read it (not accepted, cancelled
      // or re-quoted in between). Inserting the quote first would take a key-share lock on the order
      // and two concurrent quotes would then deadlock on the update.
      const { count } = await tx.order.updateMany({
        where: { id: order.id, status: order.status, currentQuoteId: order.currentQuoteId },
        data: { status: "quoted" },
      });
      if (count === 0) throw new Conflict();
      const quote = await tx.quote.create({
        data: { orderId: order.id, cakePrice, deliveryFee: order.deliveryFee, total, depositPercent, deposit, note, createdAt: now },
      });
      await tx.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
      await tx.orderEvent.create({ data: { orderId: order.id, from: order.status, to: "quoted", actorId: viewer.id, at: now } });
      return quote.id;
    });
  } catch (e) {
    if (e instanceof Conflict) return err("CONFLICT");
    throw e;
  }

  const again = order.status === "quoted" ? "шинэчилсэн " : "";
  await notifyUser(
    order.customerId,
    `${order.bakery.name}: ${order.code} захиалгын ${again}үнийн санал ${formatMnt(total)}, урьдчилгаа ${formatMnt(deposit)}. Захиалгаа нээж зөвшөөрнө үү.`,
    `/orders/${order.code}`,
  );
  return ok({ quoteId });
}

const declineInput = z.object({ reason: z.string().trim().min(QUOTE_LIMITS.reasonMin).max(QUOTE_LIMITS.reasonMax) });

/** The тогооч turns a request down (before the customer accepts), with a reason the customer is sent. */
export async function declineOrder(
  viewer: Viewer,
  code: string,
  input: unknown,
  now: Date = new Date(),
): Promise<Result<null, BakerOrderError>> {
  const order = await ownOrder(viewer, code, now);
  if (!order) return err("NOT_FOUND");
  const parsed = declineInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { reason } = parsed.data;
  const t = transition(order, "baker", "decline", now);
  if (!t.ok) return err("INVALID_TRANSITION");

  const changed = await db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: "declined", closedAt: now, closedReason: reason },
    });
    if (count === 0) return false;
    await tx.orderEvent.create({ data: { orderId: order.id, from: order.status, to: "declined", actorId: viewer.id, reason, at: now } });
    return true;
  });
  if (!changed) return err("CONFLICT");

  await notifyUser(order.customerId, `${order.bakery.name}: ${order.code} захиалгаас татгалзлаа. Шалтгаан: ${reason}`, `/orders/${order.code}`);
  return ok(null);
}
