import { Prisma, type District, type EventType } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { type UploadError, processUpload } from "@/lib/images/process";
import { imageStore } from "@/lib/images/store";
import { consumeRateLimit } from "@/lib/rate-limit";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { getOwnedBakery } from "@/modules/identity/bakery";
import { notifyBakeryOwner } from "@/modules/notifications/notify";
import { getFulfillment } from "@/modules/storefront/fulfillment";
import { DISTRICT_CODES, EVENT_TYPE_CODES } from "@/modules/storefront/labels";
import { quoteCustomCake } from "@/modules/storefront/pricing";
import { getPublicBakery } from "@/modules/storefront/public";
import { newOrderCode } from "./code";
import { earliestDate, ubToday } from "./rules";

export const ORDER_LIMITS = { images: 5, note: 2000, address: 300, perHour: 5, maxDaysAhead: 365 } as const;

export type CreateOrderError =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "OWN_BAKERY"
  | "NO_PRICING"
  | "INVALID_SELECTION"
  | "DATE_TOO_EARLY"
  | "DATE_TOO_LATE"
  | "PICKUP_UNAVAILABLE"
  | "DELIVERY_UNAVAILABLE"
  | "DISTRICT_NOT_SERVED"
  | "ADDRESS_REQUIRED"
  | "TOO_MANY_IMAGES"
  | "RATE_LIMITED"
  | UploadError;

/** "2026-11-20" → that calendar day at UTC midnight (how `@db.Date` is stored); impossible days are refused. */
export const calendarDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform((s, ctx) => {
    const d = new Date(`${s}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
      ctx.addIssue({ code: "custom", message: "invalid date" });
      return z.NEVER;
    }
    return d;
  });

export const optional = <T extends string>(values: readonly T[]) =>
  z
    .union([z.literal(""), z.enum(values as [T, ...T[]])])
    .optional()
    .transform((v) => (v ? v : null));

/** When and how the cake is handed over, and the note: the same for every custom request. */
export const handoverInput = z.object({
  eventDate: calendarDay,
  eventType: optional<EventType>(EVENT_TYPE_CODES),
  fulfillment: z.enum(["pickup", "delivery"]),
  district: optional<District>(DISTRICT_CODES),
  address: z.string().trim().max(ORDER_LIMITS.address).default(""),
  note: z.string().trim().max(ORDER_LIMITS.note).default(""),
});
export type HandoverInput = z.infer<typeof handoverInput>;

const requestInput = handoverInput.extend({
  sizeId: z.string().min(1).max(64),
  optionIds: z.array(z.string().min(1).max(64)).max(100).default([]),
});

const DAY_MS = 86_400_000;

/**
 * A customer's custom-cake request to an approved bakery. The price is recomputed here from the
 * bakery's own configuration (client totals are ignored) and kept as a snapshot on the order.
 */
export async function createCustomOrder(
  customerId: string,
  slug: string,
  input: unknown,
  images: Uint8Array[] = [],
  now: Date = new Date(),
): Promise<Result<{ code: string }, CreateOrderError>> {
  const parsed = requestInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const req = parsed.data;

  const bakery = await getPublicBakery(slug);
  if (!bakery) return err("NOT_FOUND"); // missing, pending or suspended: no new orders
  if ((await getOwnedBakery(customerId))?.id === bakery.id) return err("OWN_BAKERY");

  const quote = await quoteCustomCake(bakery.id, { sizeId: req.sizeId, optionIds: req.optionIds });
  if (!quote.ok) return err(quote.error === "NO_PRICING" ? "NO_PRICING" : "INVALID_SELECTION");

  const { sizeName, base, lines, total } = quote.value;
  return placeCustomOrder({
    customerId,
    bakeryId: bakery.id,
    req,
    minLeadDays: quote.value.minLeadDays,
    estimate: { sizeId: req.sizeId, optionIds: req.optionIds, sizeName, base, lines, total },
    images,
    now,
  });
}

/**
 * The rest of a custom request once the cake is priced: date, handover, images and the rate limit are checked, then the
 * order is stored as "requested" with the estimate snapshot and the тогооч is told.
 */
export async function placeCustomOrder(args: {
  customerId: string;
  bakeryId: string;
  req: HandoverInput;
  minLeadDays: number;
  estimate: Prisma.InputJsonValue;
  images: Uint8Array[];
  now: Date;
}): Promise<Result<{ code: string }, CreateOrderError>> {
  const { customerId, req, images, now } = args;
  const bakery = { id: args.bakeryId };
  if (req.eventDate < earliestDate(now, args.minLeadDays)) return err("DATE_TOO_EARLY");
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

  if (images.length > ORDER_LIMITS.images) return err("TOO_MANY_IMAGES");
  const processed: Buffer[] = [];
  for (const image of images) {
    const r = await processUpload(image);
    if (!r.ok) return r;
    processed.push(r.value.bytes);
  }

  // Counted only for requests that would otherwise be accepted.
  const limit = await consumeRateLimit(`order:create:${customerId}`, ORDER_LIMITS.perHour, 3600, now);
  if (!limit.allowed) return err("RATE_LIMITED");

  const store = imageStore("private");
  const referenceKeys = await Promise.all(processed.map((bytes) => store.put(bytes)));

  let code: string;
  try {
    code = await insertWithFreshCode((code) =>
      db.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            code,
            bakeryId: bakery.id,
            customerId,
            kind: "custom",
            eventDate: req.eventDate,
            eventType: req.eventType,
            fulfillment: req.fulfillment,
            district: delivery ? req.district : null,
            address: delivery ? req.address : null,
            deliveryFee: delivery ? handover.delivery.fee : 0,
            estimate: args.estimate,
            note: req.note,
            referenceKeys,
          },
        });
        await tx.orderEvent.create({ data: { orderId: order.id, from: null, to: "requested", actorId: customerId, at: now } });
      }),
    );
  } catch (e) {
    await Promise.all(referenceKeys.map((k) => store.delete(k)));
    throw e;
  }

  // After commit; a failed notification is logged and never undoes the order.
  await notifyBakeryOwner(
    bakery.id,
    `Шинэ захиалгын хүсэлт ${code}: custom торт, ${req.eventDate.toISOString().slice(0, 10)}. Самбар → Захиалга хэсгээс үнийн санал илгээнэ үү.`,
    `/dashboard/orders/${code}`,
  );
  return ok({ code });
}

/** Runs `insert` with a new random code, retrying the rare clash with an existing one. */
export async function insertWithFreshCode(insert: (code: string) => Promise<unknown>, attempts = 5): Promise<string> {
  for (let i = 1; ; i++) {
    const code = newOrderCode();
    try {
      await insert(code);
      return code;
    } catch (e) {
      const clash = e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && String(e.meta?.target).includes("code");
      if (!clash || i >= attempts) throw e;
    }
  }
}
