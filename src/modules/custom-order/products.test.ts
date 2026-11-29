import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { saveFulfillment } from "../storefront/fulfillment";
import { addProduct, updateProduct } from "../storefront/products";
import type { Viewer } from "./access";
import { cancelOrder } from "./customer";
import { declineOrder, sendQuote } from "./baker";
import { acceptProducts, createProductOrder } from "./products";

// 10:00 on 18 Nov in Ulaanbaatar.
const NOW = new Date("2026-11-18T02:00:00Z");
const HOUR = 3_600_000;

async function shop(slug = "pr-shop") {
  const { user: owner } = await createUser();
  const r = await openBakery(owner.id, { name: "Сайхан", slug, phone: "99110000" });
  if (!r.ok) throw new Error(r.error);
  const bakeryId = r.value.id;
  await db.bakery.update({ where: { id: bakeryId }, data: { status: "approved" } });
  await saveFulfillment(bakeryId, { pickupEnabled: true, deliveryEnabled: true, deliveryFee: 10000, deliveryDistricts: ["bayanzurkh"] });
  const add = async (name: string, price: number, leadDays: number) => {
    const p = await addProduct(bakeryId, { name, price, leadDays });
    if (!p.ok) throw new Error(p.error);
    return p.value;
  };
  const eclair = await add("Эклер", 4000, 0);
  const pie = await add("Алимны бялуу", 35000, 2);
  const { user: customer } = await createUser();
  return {
    owner,
    bakeryId,
    eclair,
    pie,
    customer,
    baker: { id: owner.id, bakeryId, roles: ["customer", "baker"] } as Viewer,
    viewer: { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer,
  };
}

type Shop = Awaited<ReturnType<typeof shop>>;

const order = (s: Shop, extra: Record<string, unknown> = {}) => ({
  items: [
    { productId: s.eclair.id, qty: 6 },
    { productId: s.pie.id, qty: "1" },
  ],
  eventDate: "2026-11-20",
  fulfillment: "pickup",
  note: "Эклерийг тусад нь савлана уу",
  ...extra,
});

async function placed(s: Shop, extra: Record<string, unknown> = {}) {
  const r = await createProductOrder(s.customer.id, "pr-shop", order(s, extra), NOW);
  if (!r.ok) throw new Error(r.error);
  return r.value.code;
}

/** An order from before direct payment: still a request waiting for the тогооч (acceptProducts). */
async function legacy(s: Shop, extra: Record<string, unknown> = {}) {
  const code = await placed(s, extra);
  await db.order.update({ where: { code }, data: { status: "requested", depositDueAt: null, currentQuoteId: null } });
  await db.quote.deleteMany({ where: { order: { code } } });
  await db.orderEvent.updateMany({ where: { order: { code } }, data: { to: "requested" } });
  return code;
}

beforeEach(async () => {
  await resetDatabase();
  await clearNotices();
});

describe("createProductOrder", () => {
  it("stores a snapshot of each line and waits for the whole amount at once, telling no one yet", async () => {
    const s = await shop();
    const code = await placed(s, { fulfillment: "delivery", district: "bayanzurkh", address: "13-р хороолол" });
    const saved = await db.order.findUniqueOrThrow({ where: { code }, include: { items: { orderBy: { unitPrice: "asc" } }, events: true, currentQuote: true } });
    expect(saved).toMatchObject({ kind: "products", status: "awaiting_deposit", customerId: s.customer.id, deliveryFee: 10000, estimate: null });
    expect(saved.depositDueAt).toEqual(new Date(NOW.getTime() + 24 * HOUR));
    // 6 × 4,000 + 35,000 = 59,000; + 10,000 delivery = 69,000, all of it paid now.
    expect(saved.currentQuote).toMatchObject({ cakePrice: 59000, deliveryFee: 10000, total: 69000, depositPercent: 100, deposit: 69000 });
    expect(saved.items).toMatchObject([
      { productId: s.eclair.id, name: "Эклер", unitPrice: 4000, qty: 6 },
      { productId: s.pie.id, name: "Алимны бялуу", unitPrice: 35000, qty: 1 },
    ]);
    expect(saved.events).toMatchObject([{ from: null, to: "awaiting_deposit", actorId: s.customer.id }]);
    // The тогооч is told once it is paid (payments/confirm.ts), not before.
    expect(await notices()).toEqual([]);

    // Later price changes do not touch the order.
    await updateProduct(s.bakeryId, s.eclair.id, { name: "Эклер (шинэ)", price: 6000, leadDays: 0 });
    const again = await db.orderItem.findFirstOrThrow({ where: { orderId: saved.id, productId: s.eclair.id } });
    expect(again).toMatchObject({ name: "Эклер", unitPrice: 4000 });
  });

  it("ignores any price the client sends", async () => {
    const s = await shop();
    const code = await placed(s, { items: [{ productId: s.eclair.id, qty: 2, unitPrice: 1, price: 1 }], total: 2 });
    expect(await db.orderItem.findFirstOrThrow({ where: { order: { code } } })).toMatchObject({ unitPrice: 4000, qty: 2 });
  });

  it("needs the slowest product's lead days", async () => {
    const s = await shop();
    expect(await createProductOrder(s.customer.id, "pr-shop", order(s, { eventDate: "2026-11-19" }), NOW)).toEqual({ ok: false, error: "DATE_TOO_EARLY" });
    // Eclairs alone are ready the same day.
    const sameDay = order(s, { eventDate: "2026-11-18", items: [{ productId: s.eclair.id, qty: 1 }] });
    expect((await createProductOrder(s.customer.id, "pr-shop", sameDay, NOW)).ok).toBe(true);
    expect(await createProductOrder(s.customer.id, "pr-shop", order(s, { eventDate: "2027-12-01" }), NOW)).toEqual({ ok: false, error: "DATE_TOO_LATE" });
  });

  it("refuses unavailable, unknown and other bakeries' products", async () => {
    const s = await shop();
    const other = await shop("pr-other");
    await updateProduct(s.bakeryId, s.pie.id, { name: "Алимны бялуу", price: 35000, leadDays: 2, available: "" });
    for (const productId of [s.pie.id, "nope", other.eclair.id]) {
      const r = await createProductOrder(s.customer.id, "pr-shop", order(s, { items: [{ productId, qty: 1 }] }), NOW);
      expect(r).toEqual({ ok: false, error: "PRODUCT_UNAVAILABLE" });
    }
    expect(await db.order.count()).toBe(0);
  });

  it("checks quantities, the cart and the handover like a custom request", async () => {
    const s = await shop();
    const bad = [
      { items: [{ productId: s.eclair.id, qty: 0 }] },
      { items: [{ productId: s.eclair.id, qty: 21 }] },
      { items: [{ productId: s.eclair.id, qty: 1.5 }] },
      { items: [{ productId: s.eclair.id, qty: 1 }, { productId: s.eclair.id, qty: 2 }] },
      { eventDate: "2026-02-30" },
    ];
    for (const extra of bad) {
      expect(await createProductOrder(s.customer.id, "pr-shop", order(s, extra), NOW)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    expect(await createProductOrder(s.customer.id, "pr-shop", order(s, { items: [] }), NOW)).toEqual({ ok: false, error: "NO_ITEMS" });
    const delivery = (extra: Record<string, unknown>) => createProductOrder(s.customer.id, "pr-shop", order(s, { fulfillment: "delivery", ...extra }), NOW);
    expect(await delivery({ district: "khan_uul", address: "x" })).toEqual({ ok: false, error: "DISTRICT_NOT_SERVED" });
    expect(await delivery({ district: "bayanzurkh" })).toEqual({ ok: false, error: "ADDRESS_REQUIRED" });
  });

  it("refuses the тогооч's own bakery and bakeries not open for orders", async () => {
    const s = await shop();
    expect(await createProductOrder(s.owner.id, "pr-shop", order(s), NOW)).toEqual({ ok: false, error: "OWN_BAKERY" });
    await db.bakery.update({ where: { id: s.bakeryId }, data: { status: "suspended" } });
    expect(await createProductOrder(s.customer.id, "pr-shop", order(s), NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});

describe("acceptProducts (orders placed before direct payment)", () => {
  it("goes straight to awaiting deposit with the amounts kept as a quote; a notification to both", async () => {
    const s = await shop();
    const code = await legacy(s, { fulfillment: "delivery", district: "bayanzurkh", address: "13-р хороолол" });
    await clearNotices();

    const r = await acceptProducts(s.baker, code, NOW);
    expect(r).toEqual({ ok: true, value: { depositDueAt: new Date(NOW.getTime() + 24 * HOUR) } });
    const saved = await db.order.findUniqueOrThrow({ where: { code }, include: { currentQuote: true, events: { orderBy: { at: "asc" } } } });
    expect(saved).toMatchObject({ status: "awaiting_deposit", depositDueAt: new Date(NOW.getTime() + 24 * HOUR) });
    // 6 × 4,000 + 35,000 = 59,000; + 10,000 delivery = 69,000; 50% → 34,500.
    expect(saved.currentQuote).toMatchObject({ cakePrice: 59000, deliveryFee: 10000, total: 69000, depositPercent: 50, deposit: 34500 });
    expect(saved.events.at(-1)).toMatchObject({ from: "requested", to: "awaiting_deposit", actorId: s.owner.id });
    expect((await notices()).map((m) => m.to).sort()).toEqual([s.customer.phone, s.owner.phone].sort());
    expect((await notices()).find((m) => m.to === s.customer.phone)?.text).toContain("34,500₮-ийг 11/19 10:00-аас өмнө");
  });

  it("is NOT_FOUND for the customer and strangers, and only works once on a requested order", async () => {
    const s = await shop();
    const code = await legacy(s);
    const { user: stranger } = await createUser();
    for (const v of [s.viewer, { id: stranger.id, bakeryId: null, roles: ["customer"] } as Viewer]) {
      expect(await acceptProducts(v, code, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    }
    expect((await acceptProducts(s.baker, code, NOW)).ok).toBe(true);
    expect(await acceptProducts(s.baker, code, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });

  it("has no quote round, but can be declined, or cancelled by the customer", async () => {
    const s = await shop();
    const declined = await legacy(s);
    expect(await sendQuote(s.baker, declined, { cakePrice: "50000", note: "x" }, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    expect((await declineOrder(s.baker, declined, { reason: "Тэр өдөр амралттай" }, NOW)).ok).toBe(true);
    expect(await acceptProducts(s.baker, declined, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });

    const cancelled = await legacy(s);
    expect((await acceptProducts(s.baker, cancelled, NOW)).ok).toBe(true);
    expect((await cancelOrder(s.viewer, cancelled, new Date(NOW.getTime() + HOUR))).ok).toBe(true);
  });

  it("races the customer's cancel: exactly one wins", async () => {
    for (let round = 0; round < 5; round++) {
      await resetDatabase();
      const s = await shop();
      const code = await legacy(s);
      const [accept, cancel] = await Promise.all([acceptProducts(s.baker, code, NOW), cancelOrder(s.viewer, code, NOW)]);
      expect([accept.ok, cancel.ok].filter(Boolean)).toHaveLength(1);
      const saved = await db.order.findUniqueOrThrow({ where: { code } });
      if (accept.ok) {
        expect(saved.status).toBe("awaiting_deposit");
        expect(!cancel.ok && cancel.error).toBe("CONFLICT");
      } else {
        expect(saved).toMatchObject({ status: "cancelled", currentQuoteId: null });
        expect(await db.quote.count()).toBe(0);
      }
    }
  });
});
