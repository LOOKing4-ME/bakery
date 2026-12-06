import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import type { DbClient } from "@/lib/db-client";
import { consumeRateLimit } from "@/lib/rate-limit";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { type Viewer, loadOrderFor } from "../custom-order/access";
import { notifyBakeryOwner } from "../notifications/notify";
import { shortName } from "./names";

import { REVIEW_LIMITS } from "./limits";

export { REVIEW_LIMITS };

export type ReviewError = "NOT_FOUND" | "INVALID_INPUT" | "INVALID_TRANSITION" | "RATE_LIMITED";

const input = z.object({
  rating: z.string().trim().regex(/^[1-5]$/).transform(Number),
  comment: z.string().trim().max(REVIEW_LIMITS.comment).optional().default(""),
});

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/**
 * The customer rates their handed-over order, or edits the rating they gave (any time; one review per order). The
 * тогооч hears about a new review, not about edits.
 */
export async function submitReview(
  viewer: Viewer,
  code: string,
  raw: unknown,
  now: Date = new Date(),
): Promise<Result<{ created: boolean }, ReviewError>> {
  const loaded = await loadOrderFor(viewer, code, now);
  if (!loaded || loaded.as !== "customer") return err("NOT_FOUND");
  const { order } = loaded;
  if (order.status !== "handed_over") return err("INVALID_TRANSITION");
  const parsed = input.safeParse(raw ?? undefined);
  if (!parsed.success) return err("INVALID_INPUT");
  const { rating, comment } = parsed.data;

  const limit = await consumeRateLimit(`reviews:write:${viewer.id}`, REVIEW_LIMITS.perHour, 3600, now);
  if (!limit.allowed) return err("RATE_LIMITED");

  const update = () => db.review.update({ where: { orderId: order.id }, data: { rating, comment, updatedAt: now } });
  let created = false;
  if (await db.review.findUnique({ where: { orderId: order.id }, select: { id: true } })) {
    await update();
  } else {
    try {
      await db.review.create({
        data: { orderId: order.id, bakeryId: order.bakeryId, customerId: order.customerId, rating, comment, createdAt: now, updatedAt: now },
      });
      created = true;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      await update(); // another submit made it a moment ago
    }
  }

  if (created) await notifyBakeryOwner(order.bakeryId, `${order.code} захиалгад ${rating} одтой үнэлгээ ирлээ.`, "/dashboard/reviews");
  return ok({ created });
}

export interface OwnReview {
  rating: number;
  comment: string;
  edited: boolean;
  hidden: boolean;
}

/** The review on an order, for its customer's order page. */
export async function reviewFor(orderId: string): Promise<OwnReview | null> {
  const r = await db.review.findUnique({ where: { orderId } });
  return r ? { rating: r.rating, comment: r.comment, edited: r.updatedAt > r.createdAt, hidden: r.hiddenAt !== null } : null;
}

/** Average (one decimal) and count of the bakery's visible reviews; null when there are none. */
export async function ratingSummary(bakeryId: string): Promise<{ average: number; count: number } | null> {
  const a = await db.review.aggregate({ where: { bakeryId, hiddenAt: null }, _avg: { rating: true }, _count: { _all: true } });
  if (a._count._all === 0 || a._avg.rating === null) return null;
  return { average: Math.round(a._avg.rating * 10) / 10, count: a._count._all };
}

/** Codes of the orders this customer has already reviewed. */
export async function reviewedCodes(customerId: string): Promise<Set<string>> {
  const rows = await db.review.findMany({ where: { customerId }, select: { order: { select: { code: true } } } });
  return new Set(rows.map((r) => r.order.code));
}

/** The average of each bakery that has visible reviews, for lists. One query. */
export async function ratingAverages(bakeryIds: string[]): Promise<Map<string, number>> {
  const rows = await db.review.groupBy({ by: ["bakeryId"], where: { bakeryId: { in: bakeryIds }, hiddenAt: null }, _avg: { rating: true } });
  return new Map(rows.flatMap((r) => (r._avg.rating === null ? [] : [[r.bakeryId, Math.round(r._avg.rating * 10) / 10] as const])));
}

export interface PublicReview {
  rating: number;
  comment: string;
  author: string;
  createdAt: Date;
  edited: boolean;
}

/** The bakery's visible reviews, newest first, with abbreviated names only. Nothing else about the customer or order. */
export async function listPublicReviews(bakeryId: string, limit: number): Promise<{ items: PublicReview[]; more: boolean }> {
  const rows = await db.review.findMany({
    where: { bakeryId, hiddenAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: { rating: true, comment: true, createdAt: true, updatedAt: true, customer: { select: { name: true } } },
  });
  return {
    items: rows.slice(0, limit).map((r) => ({
      rating: r.rating,
      comment: r.comment,
      author: shortName(r.customer.name),
      createdAt: r.createdAt,
      edited: r.updatedAt > r.createdAt,
    })),
    more: rows.length > limit,
  };
}

export interface BakerReview extends OwnReview {
  id: string;
  code: string;
  author: string;
  createdAt: Date;
}

/** All of a bakery's reviews (hidden ones too), for its тогооч and for admins. */
export async function listBakeryReviews(bakeryId: string): Promise<BakerReview[]> {
  const rows = await db.review.findMany({
    where: { bakeryId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { order: { select: { code: true } }, customer: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    code: r.order.code,
    author: shortName(r.customer.name),
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt,
    edited: r.updatedAt > r.createdAt,
    hidden: r.hiddenAt !== null,
  }));
}

/** Hides or shows a review (admin decision; the caller writes the audit row in the same transaction). */
export async function setReviewHidden(
  bakeryId: string,
  reviewId: string,
  hidden: boolean,
  tx: DbClient,
  now: Date = new Date(),
): Promise<Result<{ changed: boolean }, "NOT_FOUND">> {
  const r = await tx.review.findFirst({ where: { id: reviewId, bakeryId }, select: { hiddenAt: true } });
  if (!r) return err("NOT_FOUND");
  if ((r.hiddenAt !== null) === hidden) return ok({ changed: false });
  await tx.review.update({ where: { id: reviewId }, data: { hiddenAt: hidden ? now : null } });
  return ok({ changed: true });
}
