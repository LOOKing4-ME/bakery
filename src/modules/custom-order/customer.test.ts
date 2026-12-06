import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { saveFulfillment } from "../storefront/fulfillment";
import { type Viewer, loadOrderFor } from "./access";
import { sendQuote } from "./baker";
import { CODE_ALPHABET } from "./code";
import { acceptQuote, cancelOrder } from "./customer";

// 10:00 on 18 Nov in Ulaanbaatar.
const NOW = new Date("2026-11-18T02:00:00Z");
const HOUR = 3_600_000;

let seq = 0;
async function setup(slug = "cu-shop") {
  const { user: owner } = await createUser();
  const r = await openBakery(owner.id, { name: `Бэйкери ${slug}`, slug, phone: "99110000" });
  if (!r.ok) throw new Error(r.error);
  await db.bakery.update({ where: { id: r.value.id }, data: { status: "approved" } });
  await saveFulfillment(r.value.id, { pickupEnabled: true, deliveryEnabled: false, deliveryFee: 0, deliveryDistricts: [] });
  const { user: customer } = await createUser();
  seq += 1;
  const order = await db.order.create({
    data: {
      code: `CUST-${CODE_ALPHABET[Math.floor(seq / 31) % 31]}${CODE_ALPHABET[seq % 31]}22`,
      bakeryId: r.value.id,
      customerId: customer.id,
      kind: "custom",
      eventDate: new Date("2026-11-25T00:00:00Z"),
      fulfillment: "pickup",
      estimate: { sizeName: "2 кг", base: 80000, lines: [], total: 80000 },
    },
  });
  return {
    owner,
    customer,
    order,
    baker: { id: owner.id, bakeryId: r.value.id, roles: ["customer", "baker"] } as Viewer,
    viewer: { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer,
  };
}

async function quoted(s: Awaited<ReturnType<typeof setup>>, price = "80000", at = NOW) {
  const r = await sendQuote(s.baker, s.order.code, { cakePrice: price, note: price === "80000" ? "" : "өөр" }, at);
  if (!r.ok) throw new Error(r.error);
  return r.value.quoteId;
}

beforeEach(async () => {
  await resetDatabase();
  await clearNotices();
});

describe("acceptQuote", () => {
  it("accepts the current quote: awaiting deposit for 24 hours, one event, a notification to both", async () => {
    const s = await setup();
    const quoteId = await quoted(s);
    await clearNotices();

    const r = await acceptQuote(s.viewer, s.order.code, quoteId, NOW);
    expect(r).toEqual({ ok: true, value: { depositDueAt: new Date(NOW.getTime() + 24 * HOUR) } });
    const saved = await db.order.findUniqueOrThrow({ where: { id: s.order.id }, include: { events: { orderBy: { at: "asc" } } } });
    expect(saved).toMatchObject({ status: "awaiting_deposit", depositDueAt: new Date(NOW.getTime() + 24 * HOUR) });
    expect(saved.events.at(-1)).toMatchObject({ from: "quoted", to: "awaiting_deposit", actorId: s.customer.id });
    expect((await notices()).map((m) => m.to).sort()).toEqual([s.customer.phone, s.owner.phone].sort());
    expect((await notices()).every((m) => m.text.includes(s.order.code))).toBe(true);
    expect((await notices()).find((m) => m.to === s.customer.phone)?.text).toContain("40,000₮-ийг 11/19 10:00-аас өмнө");
  });

  it("refuses an old quote once the тогооч has replaced it", async () => {
    const s = await setup();
    const old = await quoted(s);
    await quoted(s, "90000", new Date(NOW.getTime() + 60_000));
    expect(await acceptQuote(s.viewer, s.order.code, old, NOW)).toEqual({ ok: false, error: "QUOTE_CHANGED" });
    expect((await db.order.findUniqueOrThrow({ where: { id: s.order.id } })).status).toBe("quoted");
  });

  it("is NOT_FOUND for the тогооч and strangers, and needs a quote to accept", async () => {
    const s = await setup();
    const { user: stranger } = await createUser();
    expect(await acceptQuote(s.viewer, s.order.code, "nothing", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    const quoteId = await quoted(s);
    for (const v of [s.baker, { id: stranger.id, bakeryId: null, roles: ["customer"] } as Viewer]) {
      expect(await acceptQuote(v, s.order.code, quoteId, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    }
  });

  it("cannot accept twice, or after the event day has passed", async () => {
    const s = await setup();
    const quoteId = await quoted(s);
    expect((await acceptQuote(s.viewer, s.order.code, quoteId, NOW)).ok).toBe(true);
    expect(await acceptQuote(s.viewer, s.order.code, quoteId, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });

    const late = await setup("cu-late");
    const q2 = await quoted(late);
    const afterEvent = new Date("2026-11-26T02:00:00Z");
    expect(await acceptQuote(late.viewer, late.order.code, q2, afterEvent)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    expect((await db.order.findUniqueOrThrow({ where: { id: late.order.id } })).status).toBe("expired");
  });

  it("races a re-quote: exactly one of them wins", async () => {
    for (let round = 0; round < 5; round++) {
      await resetDatabase();
      const s = await setup(`cu-race-${round}`);
      const quoteId = await quoted(s);
      const [accept, requote] = await Promise.all([
        acceptQuote(s.viewer, s.order.code, quoteId, NOW),
        sendQuote(s.baker, s.order.code, { cakePrice: "95000", note: "өөр" }, NOW),
      ]);
      expect([accept.ok, requote.ok].filter(Boolean)).toHaveLength(1);
      const saved = await db.order.findUniqueOrThrow({ where: { id: s.order.id } });
      if (accept.ok) {
        expect(saved).toMatchObject({ status: "awaiting_deposit", currentQuoteId: quoteId });
        expect(!requote.ok && requote.error).toBe("CONFLICT");
      } else {
        expect(saved.status).toBe("quoted");
        expect(accept.error).toBe("QUOTE_CHANGED");
      }
    }
  });
});

describe("the 24-hour deposit window", () => {
  it("expires exactly at its end when the order is next looked at", async () => {
    const s = await setup();
    await acceptQuote(s.viewer, s.order.code, await quoted(s), NOW);
    const due = new Date(NOW.getTime() + 24 * HOUR);
    expect((await loadOrderFor(s.viewer, s.order.code, new Date(due.getTime() - 1)))?.order.status).toBe("awaiting_deposit");
    const r = await loadOrderFor(s.baker, s.order.code, due);
    expect(r?.order).toMatchObject({ status: "expired", closedReason: "Урьдчилгаа 24 цагийн дотор төлөгдөөгүй" });
  });
});

describe("cancelOrder", () => {
  it("lets the customer cancel any open order, up to awaiting deposit; the тогооч is notified", async () => {
    for (const stage of ["requested", "quoted", "awaiting_deposit"] as const) {
      await resetDatabase();
      await clearNotices();
      const s = await setup(`cu-cancel-${stage.replace("_", "-")}`);
      if (stage !== "requested") {
        const q = await quoted(s);
        if (stage === "awaiting_deposit") await acceptQuote(s.viewer, s.order.code, q, NOW);
      }
      await clearNotices();
      const later = new Date(NOW.getTime() + HOUR);
      expect((await cancelOrder(s.viewer, s.order.code, later)).ok).toBe(true);
      const saved = await db.order.findUniqueOrThrow({ where: { id: s.order.id }, include: { events: { orderBy: { at: "asc" } } } });
      expect(saved).toMatchObject({ status: "cancelled", closedAt: later });
      expect(saved.events.at(-1)).toMatchObject({ from: stage, to: "cancelled", actorId: s.customer.id });
      expect((await notices())).toEqual([{ to: s.owner.phone, text: expect.stringContaining(s.order.code), href: expect.stringMatching(/^\/dashboard\/orders\/[2-9A-Z]{4}-[2-9A-Z]{4}$/) }]);
    }
  });

  it("is NOT_FOUND for the тогооч and cannot cancel a closed order", async () => {
    const s = await setup();
    expect(await cancelOrder(s.baker, s.order.code, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect((await cancelOrder(s.viewer, s.order.code, NOW)).ok).toBe(true);
    expect(await cancelOrder(s.viewer, s.order.code, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });
});

describe("double clicks", () => {
  it("accepting twice at once moves the order once and writes one event", async () => {
    const s = await setup();
    const quoteId = await quoted(s);
    const results = await Promise.all([1, 2, 3].map(() => acceptQuote(s.viewer, s.order.code, quoteId, NOW)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    for (const r of results.filter((r) => !r.ok)) expect(["CONFLICT", "INVALID_TRANSITION"]).toContain(!r.ok && r.error);
    expect(await db.orderEvent.count({ where: { orderId: s.order.id, to: "awaiting_deposit" } })).toBe(1);
  });

  it("an order that falls due expires once, however many look at it", async () => {
    const s = await setup();
    const late = new Date("2026-11-26T02:00:00Z");
    await Promise.all([loadOrderFor(s.viewer, s.order.code, late), loadOrderFor(s.baker, s.order.code, late), cancelOrder(s.viewer, s.order.code, late)]);
    expect(await db.orderEvent.count({ where: { orderId: s.order.id, to: "expired" } })).toBe(1);
  });
});
