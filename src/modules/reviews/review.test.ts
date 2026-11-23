import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import type { Viewer } from "../custom-order/access";
import { CODE_ALPHABET } from "../custom-order/code";
import { openBakery } from "../identity/bakery";
import { REVIEW_LIMITS, listBakeryReviews, listPublicReviews, ratingAverages, ratingSummary, reviewFor, reviewedCodes, setReviewHidden, submitReview } from "./review";

const NOW = new Date("2026-11-23T02:00:00Z");
const later = (m: number) => new Date(NOW.getTime() + m * 60_000);

let seq = 0;
async function bakery() {
  seq += 1;
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: "Үнэлгээ", slug: `rv-shop-${seq}`, phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  return { owner, bakeryId: b.value.id, baker: { id: owner.id, bakeryId: b.value.id, roles: ["customer", "baker"] } as Viewer };
}

async function order(bakeryId: string, status: "handed_over" | "ready" | "cancelled" = "handed_over", name = "Сараа Батболд") {
  seq += 1;
  const { user: customer } = await createUser({ name });
  const o = await db.order.create({
    data: {
      code: `RVWS-${CODE_ALPHABET[seq % 31]}${CODE_ALPHABET[Math.floor(seq / 31) % 31]}23`,
      bakeryId,
      customerId: customer.id,
      kind: "custom",
      status,
      eventDate: new Date("2026-11-20T00:00:00Z"),
      fulfillment: "pickup",
      handedOverAt: status === "handed_over" ? new Date("2026-11-20T08:00:00Z") : null,
    },
  });
  return { order: o, customer, viewer: { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer };
}

beforeEach(async () => {
  await resetDatabase();
  await clearNotices();
});

describe("submitReview", () => {
  it("lets the customer rate a handed-over order once; the тогооч is notified", async () => {
    const s = await bakery();
    const o = await order(s.bakeryId);
    expect(await submitReview(o.viewer, o.order.code, { rating: "4", comment: "  Амттай байсан  " }, NOW)).toEqual({ ok: true, value: { created: true } });
    expect(await reviewFor(o.order.id)).toMatchObject({ rating: 4, comment: "Амттай байсан", edited: false, hidden: false });
    expect(await notices()).toEqual([{ to: s.owner.phone, text: `${o.order.code} захиалгад 4 одтой үнэлгээ ирлээ.`, href: "/dashboard/reviews" }]);
  });

  it("edits the same review any time, without a new notification", async () => {
    const s = await bakery();
    const o = await order(s.bakeryId);
    await submitReview(o.viewer, o.order.code, { rating: "4", comment: "" }, NOW);
    await clearNotices();
    expect(await submitReview(o.viewer, o.order.code, { rating: "5", comment: "Дахиад захиална" }, later(60 * 24 * 90))).toEqual({
      ok: true,
      value: { created: false },
    });
    expect(await db.review.count()).toBe(1);
    expect(await reviewFor(o.order.id)).toMatchObject({ rating: 5, comment: "Дахиад захиална", edited: true });
    expect(await notices()).toEqual([]);
  });

  it("makes one review however many arrive at once", async () => {
    const s = await bakery();
    const o = await order(s.bakeryId);
    const results = await Promise.all([3, 4, 5].map((r) => submitReview(o.viewer, o.order.code, { rating: String(r), comment: "" }, NOW)));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(results.filter((r) => r.ok && r.value.created)).toHaveLength(1);
    expect(await db.review.count()).toBe(1);
    expect(await notices()).toHaveLength(1);
  });

  it("refuses bad stars and long comments", async () => {
    const s = await bakery();
    const o = await order(s.bakeryId);
    for (const input of [{ rating: "0" }, { rating: "6" }, { rating: "4.5" }, { rating: "" }, { rating: "3", comment: "я".repeat(REVIEW_LIMITS.comment + 1) }, null]) {
      expect(await submitReview(o.viewer, o.order.code, input, NOW)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
  });

  it("is only for the customer of a handed-over order", async () => {
    const s = await bakery();
    const o = await order(s.bakeryId);
    const { user: stranger } = await createUser();
    for (const v of [s.baker, { id: stranger.id, bakeryId: null, roles: ["customer"] } as Viewer]) {
      expect(await submitReview(v, o.order.code, { rating: "5" }, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    }
    for (const status of ["ready", "cancelled"] as const) {
      const other = await order(s.bakeryId, status);
      expect(await submitReview(other.viewer, other.order.code, { rating: "5" }, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    }
    expect(await db.review.count()).toBe(0);
  });

  it("limits how often a customer can write", async () => {
    const s = await bakery();
    const o = await order(s.bakeryId);
    for (let i = 0; i < REVIEW_LIMITS.perHour; i++) await submitReview(o.viewer, o.order.code, { rating: "5" }, NOW);
    expect(await submitReview(o.viewer, o.order.code, { rating: "4" }, NOW)).toEqual({ ok: false, error: "RATE_LIMITED" });
  });
});

describe("summary and lists", () => {
  it("averages to one decimal, counts, and leaves hidden reviews out of everything public", async () => {
    const s = await bakery();
    expect(await ratingSummary(s.bakeryId)).toBeNull();
    const ratings = [5, 4, 4];
    const ids: string[] = [];
    for (const [i, r] of ratings.entries()) {
      const o = await order(s.bakeryId, "handed_over", ["Б. Сараа", "Болд", "Бат"][i]);
      await submitReview(o.viewer, o.order.code, { rating: String(r), comment: `сэтгэгдэл ${i}` }, later(i));
      ids.push((await db.review.findFirstOrThrow({ where: { orderId: o.order.id } })).id);
    }
    expect(await ratingSummary(s.bakeryId)).toEqual({ average: 4.3, count: 3 });

    const pub = await listPublicReviews(s.bakeryId, 20);
    expect(pub.items.map((r) => [r.rating, r.author])).toEqual([
      [4, "Бат"],
      [4, "Болд"],
      [5, "Сараа Б."],
    ]);
    expect(Object.keys(pub.items[0]).sort()).toEqual(["author", "comment", "createdAt", "edited", "rating"]);
    expect(pub.more).toBe(false);
    expect((await listPublicReviews(s.bakeryId, 2)).more).toBe(true);

    // An admin hides the 5-star one.
    expect(await db.$transaction((tx) => setReviewHidden(s.bakeryId, ids[0], true, tx, later(10)))).toEqual({ ok: true, value: { changed: true } });
    expect(await ratingSummary(s.bakeryId)).toEqual({ average: 4, count: 2 });
    expect(await ratingAverages([s.bakeryId, "none"])).toEqual(new Map([[s.bakeryId, 4]]));
    expect((await listPublicReviews(s.bakeryId, 20)).items).toHaveLength(2);
    const own = await listBakeryReviews(s.bakeryId);
    expect(own).toHaveLength(3);
    expect(own.find((r) => r.rating === 5)).toMatchObject({ hidden: true, code: expect.stringMatching(/^RVWS-/), comment: "сэтгэгдэл 0" });

    expect(await db.$transaction((tx) => setReviewHidden(s.bakeryId, ids[0], true, tx))).toEqual({ ok: true, value: { changed: false } });
    expect(await db.$transaction((tx) => setReviewHidden(s.bakeryId, ids[0], false, tx))).toEqual({ ok: true, value: { changed: true } });
    expect(await db.$transaction((tx) => setReviewHidden("other", ids[0], true, tx))).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await ratingSummary(s.bakeryId)).toEqual({ average: 4.3, count: 3 });
  });

  it("keeps each bakery's reviews to itself", async () => {
    const a = await bakery();
    const b = await bakery();
    const o = await order(a.bakeryId);
    await submitReview(o.viewer, o.order.code, { rating: "2", comment: "" }, NOW);
    expect(await ratingSummary(b.bakeryId)).toBeNull();
    expect(await reviewedCodes(o.viewer.id)).toEqual(new Set([o.order.code]));
    expect(await reviewedCodes("someone-else")).toEqual(new Set());
    expect(await listBakeryReviews(b.bakeryId)).toEqual([]);
  });
});

describe("submitReview race", () => {
  it("turns a create that lost the race into an edit", async () => {
    const { vi } = await import("vitest");
    const s = await bakery();
    const o = await order(s.bakeryId);
    await submitReview(o.viewer, o.order.code, { rating: "3" }, NOW);
    // Pretend this request looked before the other one wrote: it tries to create and hits the unique order id.
    const spy = vi.spyOn(db.review, "findUnique").mockResolvedValueOnce(null);
    expect(await submitReview(o.viewer, o.order.code, { rating: "5" }, later(1))).toEqual({ ok: true, value: { created: false } });
    spy.mockRestore();
    expect(await db.review.count()).toBe(1);
    expect((await reviewFor(o.order.id))?.rating).toBe(5);
  });
});
