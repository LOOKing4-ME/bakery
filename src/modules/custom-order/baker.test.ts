import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { saveFulfillment } from "../storefront/fulfillment";
import type { Viewer } from "./access";
import { bakeryOrderCounts, declineOrder, listBakeryOrders, sendQuote } from "./baker";
import { CODE_ALPHABET } from "./code";

// 10:00 on 18 Nov in Ulaanbaatar.
const NOW = new Date("2026-11-18T02:00:00Z");
const MIN = 60_000;

let seq = 0;
async function shop(slug = "bk-shop", depositPercent = 50) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: `Бэйкери ${slug}`, slug, phone: "99110000" });
  if (!r.ok) throw new Error(r.error);
  await db.bakery.update({ where: { id: r.value.id }, data: { status: "approved" } });
  await saveFulfillment(r.value.id, {
    pickupEnabled: true,
    deliveryEnabled: true,
    deliveryFee: 10000,
    deliveryDistricts: ["bayanzurkh"],
    depositPercent,
  });
  return { owner: user, bakeryId: r.value.id, viewer: { id: user.id, bakeryId: r.value.id, roles: ["customer", "baker"] } as Viewer };
}

async function customer() {
  const { user } = await createUser();
  return { user, viewer: { id: user.id, bakeryId: null, roles: ["customer"] } as Viewer };
}

async function order(bakeryId: string, customerId: string, data: Record<string, unknown> = {}) {
  seq += 1;
  return db.order.create({
    data: {
      code: `BAKE-${CODE_ALPHABET[Math.floor(seq / 31) % 31]}${CODE_ALPHABET[seq % 31]}22`,
      bakeryId,
      customerId,
      kind: "custom",
      eventDate: new Date("2026-11-25T00:00:00Z"),
      fulfillment: "pickup",
      estimate: { sizeName: "2 кг", base: 80000, lines: [], total: 80000 },
      ...data,
    },
  });
}

beforeEach(async () => {
  await resetDatabase();
  await clearNotices();
});

describe("sendQuote", () => {
  it("quotes the estimated price without a note; deposit and delivery from the bakery's settings", async () => {
    const s = await shop("bk-quote", 60);
    const c = await customer();
    const o = await order(s.bakeryId, c.user.id, { fulfillment: "delivery", district: "bayanzurkh", address: "5-р байр", deliveryFee: 10000 });

    const r = await sendQuote(s.viewer, o.code, { cakePrice: "80000", note: "" }, NOW);
    if (!r.ok) throw new Error(r.error);

    const saved = await db.order.findUniqueOrThrow({ where: { id: o.id }, include: { currentQuote: true, events: true } });
    expect(saved.status).toBe("quoted");
    // 90,000 × 60% = 54,000; the fee is the order's snapshot, not today's setting.
    expect(saved.currentQuote).toMatchObject({ cakePrice: 80000, deliveryFee: 10000, total: 90000, depositPercent: 60, deposit: 54000 });
    expect(saved.events).toMatchObject([{ from: "requested", to: "quoted", actorId: s.owner.id, at: NOW }]);
    expect((await notices())).toEqual([{ to: c.user.phone, text: expect.stringContaining(o.code), href: expect.stringMatching(/^\/orders\/[2-9A-Z]{4}-[2-9A-Z]{4}$/) }]);
    expect((await notices())[0].text).toContain("90,000₮");
  });

  it("needs a note when the price differs from the estimate, and rounds the deposit up", async () => {
    const s = await shop("bk-note");
    const c = await customer();
    const o = await order(s.bakeryId, c.user.id);

    expect(await sendQuote(s.viewer, o.code, { cakePrice: "95001", note: "  " }, NOW)).toEqual({ ok: false, error: "NOTE_REQUIRED" });
    const r = await sendQuote(s.viewer, o.code, { cakePrice: "95001", note: "Гурван давхар болгоно" }, NOW);
    expect(r.ok).toBe(true);
    expect(await db.quote.findFirstOrThrow({ where: { orderId: o.id } })).toMatchObject({
      total: 95001,
      deposit: 47501, // ⌈95001 / 2⌉
      note: "Гурван давхар болгоно",
    });
  });

  it("refuses prices that are not whole positive tugrik and over-long notes", async () => {
    const s = await shop("bk-invalid");
    const c = await customer();
    const o = await order(s.bakeryId, c.user.id);
    for (const cakePrice of ["", "0", "-5", "12.5", "abc", "100000001"]) {
      expect(await sendQuote(s.viewer, o.code, { cakePrice, note: "x" }, NOW)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    expect(await sendQuote(s.viewer, o.code, { cakePrice: "90000", note: "x".repeat(501) }, NOW)).toEqual({
      ok: false,
      error: "INVALID_INPUT",
    });
    expect(await db.quote.count()).toBe(0);
  });

  it("replaces the current quote on a re-quote and keeps the old one as history", async () => {
    const s = await shop("bk-requote");
    const c = await customer();
    const o = await order(s.bakeryId, c.user.id);
    await sendQuote(s.viewer, o.code, { cakePrice: "80000", note: "" }, NOW);
    const first = (await db.order.findUniqueOrThrow({ where: { id: o.id } })).currentQuoteId;
    const later = new Date(NOW.getTime() + MIN);
    const r = await sendQuote(s.viewer, o.code, { cakePrice: "85000", note: "Шоколад нэмсэн" }, later);
    expect(r.ok).toBe(true);

    const saved = await db.order.findUniqueOrThrow({ where: { id: o.id }, include: { currentQuote: true, quotes: true, events: { orderBy: { at: "asc" } } } });
    expect(saved.status).toBe("quoted");
    expect(saved.currentQuoteId).not.toBe(first);
    expect(saved.currentQuote?.total).toBe(85000);
    expect(saved.quotes).toHaveLength(2);
    expect(saved.events.map((e) => [e.from, e.to])).toEqual([
      ["requested", "quoted"],
      ["quoted", "quoted"],
    ]);
    expect((await notices())).toHaveLength(2);
  });

  it("is NOT_FOUND for anyone but the bakery owner — the customer and other тогоочид included", async () => {
    const s = await shop("bk-idor");
    const other = await shop("bk-idor-other");
    const c = await customer();
    const o = await order(s.bakeryId, c.user.id);
    for (const v of [c.viewer, other.viewer]) {
      expect(await sendQuote(v, o.code, { cakePrice: "80000", note: "" }, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
      expect(await declineOrder(v, o.code, { reason: "Амжихгүй нь" }, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    }
    expect(await sendQuote(s.viewer, "NOPE-NOPE", { cakePrice: "80000", note: "" }, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("requested");
  });

  it("cannot quote closed, accepted, product or expired orders", async () => {
    const s = await shop("bk-closed");
    const c = await customer();
    const cases = [
      await order(s.bakeryId, c.user.id, { status: "awaiting_deposit", depositDueAt: new Date(NOW.getTime() + 3600_000) }),
      await order(s.bakeryId, c.user.id, { status: "declined" }),
      await order(s.bakeryId, c.user.id, { kind: "products", estimate: undefined }),
      await order(s.bakeryId, c.user.id, { eventDate: new Date("2026-11-17T00:00:00Z") }), // expires on load
    ];
    for (const o of cases) {
      expect(await sendQuote(s.viewer, o.code, { cakePrice: "80000", note: "" }, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    }
    expect((await notices())).toHaveLength(0);
  });

  it("loses cleanly to a change made in between (e.g. the customer accepting the old quote)", async () => {
    const s = await shop("bk-race");
    const c = await customer();
    const o = await order(s.bakeryId, c.user.id);
    await sendQuote(s.viewer, o.code, { cakePrice: "80000", note: "" }, NOW);
    // Two re-quotes at once: exactly one wins, the other gets CONFLICT and leaves no quote behind.
    const results = await Promise.all([
      sendQuote(s.viewer, o.code, { cakePrice: "81000", note: "a" }, NOW),
      sendQuote(s.viewer, o.code, { cakePrice: "82000", note: "b" }, NOW),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok).map((r) => !r.ok && r.error)).toEqual(["CONFLICT"]);
    expect(await db.quote.count({ where: { orderId: o.id } })).toBe(2);
  });
});

describe("declineOrder", () => {
  it("closes a request with a reason the customer is notified of", async () => {
    const s = await shop("bk-decline");
    const c = await customer();
    const o = await order(s.bakeryId, c.user.id);
    const r = await declineOrder(s.viewer, o.code, { reason: "  Тэр өдөр захиалга дүүрсэн  " }, NOW);
    expect(r.ok).toBe(true);

    const saved = await db.order.findUniqueOrThrow({ where: { id: o.id }, include: { events: true } });
    expect(saved).toMatchObject({ status: "declined", closedAt: NOW, closedReason: "Тэр өдөр захиалга дүүрсэн" });
    expect(saved.events).toMatchObject([{ from: "requested", to: "declined", actorId: s.owner.id, reason: "Тэр өдөр захиалга дүүрсэн" }]);
    expect((await notices())).toEqual([{ to: c.user.phone, text: expect.stringContaining("Тэр өдөр захиалга дүүрсэн"), href: expect.stringMatching(/^\/orders\/[2-9A-Z]{4}-[2-9A-Z]{4}$/) }]);
  });

  it("needs a 5–500 character reason and an open, not yet accepted order", async () => {
    const s = await shop("bk-decline-rules");
    const c = await customer();
    const o = await order(s.bakeryId, c.user.id, { status: "quoted" });
    expect(await declineOrder(s.viewer, o.code, { reason: "үгүй" }, NOW)).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await declineOrder(s.viewer, o.code, { reason: "x".repeat(501) }, NOW)).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect((await declineOrder(s.viewer, o.code, { reason: "Боломжгүй загвар" }, NOW)).ok).toBe(true);
    expect(await declineOrder(s.viewer, o.code, { reason: "Дахин татгалзах" }, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });

    const accepted = await order(s.bakeryId, c.user.id, { status: "awaiting_deposit", depositDueAt: new Date(NOW.getTime() + 3600_000) });
    expect(await declineOrder(s.viewer, accepted.code, { reason: "Бодлоо өөрчилсөн" }, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });
});

describe("inbox", () => {
  it("puts every order status in exactly one tab", async () => {
    const { INBOX_TABS } = await import("./baker");
    const { OrderStatus } = await import("@prisma/client");
    const placed = Object.values(INBOX_TABS).flat();
    expect([...placed].sort()).toEqual(Object.values(OrderStatus).sort());
  });

  it("sorts the bakery's orders into tabs by event date and counts them; other bakeries' orders never show", async () => {
    const s = await shop("bk-inbox");
    const other = await shop("bk-inbox-other");
    const c = await customer();
    const late = await order(s.bakeryId, c.user.id, { eventDate: new Date("2026-12-10T00:00:00Z") });
    const soon = await order(s.bakeryId, c.user.id, { eventDate: new Date("2026-11-20T00:00:00Z") });
    const quoted = await order(s.bakeryId, c.user.id, { status: "quoted" });
    await order(s.bakeryId, c.user.id, { status: "awaiting_deposit", depositDueAt: new Date(NOW.getTime() + 3600_000) });
    await order(s.bakeryId, c.user.id, { status: "declined" });
    await order(s.bakeryId, c.user.id, { eventDate: new Date("2026-11-17T00:00:00Z") }); // due: becomes closed
    await order(other.bakeryId, c.user.id);

    expect(await bakeryOrderCounts(s.bakeryId, NOW)).toEqual({ new: 2, quoted: 1, awaiting: 1, making: 0, ready: 0, closed: 2 });
    const rows = await listBakeryOrders(s.bakeryId, "new", NOW);
    expect(rows.map((r) => r.code)).toEqual([soon.code, late.code]);
    expect(rows[0]).toMatchObject({ customerName: c.user.name, total: 80000, kind: "custom" });
    expect((await listBakeryOrders(s.bakeryId, "quoted", NOW)).map((r) => r.code)).toEqual([quoted.code]);
    expect(await listBakeryOrders(s.bakeryId, "closed", NOW)).toHaveLength(2);
  });
});
