import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import type { Viewer } from "../custom-order/access";
import { CODE_ALPHABET } from "../custom-order/code";
import { openBakery } from "../identity/bakery";
import { handOver, markReady, paymentHistory } from "./fulfil";
import { memoryGateway } from "./gateway";
import { openInvoice } from "./invoices";
import { confirmInvoice } from "./confirm";

const NOW = new Date("2026-11-23T02:00:00Z");
const HOUR = 3_600_000;

let seq = 0;
async function setup(status: "in_progress" | "ready" | "awaiting_balance" = "in_progress", deposit = 40000) {
  seq += 1;
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: "Бэлэн бялуу", slug: `fl-shop-${seq}`, phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  const { user: customer } = await createUser();
  const order = await db.order.create({
    data: {
      code: `FFRD-${CODE_ALPHABET[seq % 31]}${CODE_ALPHABET[Math.floor(seq / 31) % 31]}23`,
      bakeryId: b.value.id,
      customerId: customer.id,
      kind: "custom",
      status,
      eventDate: new Date("2026-11-28T00:00:00Z"),
      fulfillment: "pickup",
    },
  });
  const quote = await db.quote.create({
    data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: deposit === 80000 ? 100 : 50, deposit },
  });
  await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
  return {
    order,
    owner,
    customer,
    baker: { id: owner.id, bakeryId: b.value.id, roles: ["customer", "baker"] } as Viewer,
    viewer: { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer,
  };
}

const load = (id: string) => db.order.findUniqueOrThrow({ where: { id }, include: { events: { orderBy: { at: "asc" } } } });

beforeEach(async () => {
  await resetDatabase();
  memoryGateway.clear();
});

describe("markReady", () => {
  it("asks the customer for the balance: awaiting_balance, one event, a notification with the amount", async () => {
    const s = await setup();
    expect(await markReady(s.baker, s.order.code, NOW)).toEqual({ ok: true, value: { status: "awaiting_balance" } });
    const order = await load(s.order.id);
    expect(order.status).toBe("awaiting_balance");
    expect(order.events.at(-1)).toMatchObject({ from: "in_progress", to: "awaiting_balance", actorId: s.owner.id });
    expect(await notices()).toEqual([
      { to: s.customer.phone, text: expect.stringContaining("Үлдэгдэл 40,000₮"), href: `/orders/${s.order.code}` },
    ]);
  });

  it("goes straight to ready when the deposit was everything", async () => {
    const s = await setup("in_progress", 80000);
    expect(await markReady(s.baker, s.order.code, NOW)).toEqual({ ok: true, value: { status: "ready" } });
    expect((await load(s.order.id)).status).toBe("ready");
    expect((await notices())[0].text).not.toContain("Үлдэгдэл");
  });

  it("is NOT_FOUND for the customer and strangers, and only works while it is being made", async () => {
    const s = await setup();
    const { user: stranger } = await createUser();
    for (const v of [s.viewer, { id: stranger.id, bakeryId: null, roles: ["customer"] } as Viewer]) {
      expect(await markReady(v, s.order.code, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    }
    expect((await markReady(s.baker, s.order.code, NOW)).ok).toBe(true);
    expect(await markReady(s.baker, s.order.code, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });

  it("moves once when clicked twice at the same time", async () => {
    const s = await setup();
    const results = await Promise.all([1, 2, 3].map(() => markReady(s.baker, s.order.code, NOW)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.orderEvent.count({ where: { orderId: s.order.id, to: "awaiting_balance" } })).toBe(1);
  });
});

describe("handOver", () => {
  it("closes a fully paid order: handed_over, handover time, a notification", async () => {
    const s = await setup("ready");
    await clearNotices();
    expect(await handOver(s.baker, s.order.code, NOW)).toEqual({ ok: true, value: null });
    const order = await load(s.order.id);
    expect(order).toMatchObject({ status: "handed_over", handedOverAt: NOW, closedAt: NOW });
    expect(order.events.at(-1)).toMatchObject({ from: "ready", to: "handed_over", actorId: s.owner.id });
    expect(await notices()).toEqual([{ to: s.customer.phone, text: expect.stringContaining(s.order.code), href: `/orders/${s.order.code}` }]);
  });

  it("refuses before the balance is paid, and for anyone but the тогооч", async () => {
    const s = await setup("awaiting_balance");
    expect(await handOver(s.baker, s.order.code, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    const r = await setup("ready");
    expect(await handOver(r.viewer, r.order.code, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});

describe("the whole paid path", () => {
  it("ready → balance invoice → paid → handed over, with the money in the ledger", async () => {
    const s = await setup();
    await markReady(s.baker, s.order.code, NOW);
    const inv = await openInvoice(s.viewer, s.order.code, "balance", NOW);
    if (!inv.ok) throw new Error(inv.error);
    memoryGateway.markPaid((await db.invoice.findUniqueOrThrow({ where: { id: inv.value.id } })).qpayInvoiceId, new Date(NOW.getTime() + HOUR));
    expect((await confirmInvoice(inv.value.id, new Date(NOW.getTime() + HOUR))).ok).toBe(true);
    expect((await load(s.order.id)).status).toBe("ready");
    expect((await handOver(s.baker, s.order.code, new Date(NOW.getTime() + 2 * HOUR))).ok).toBe(true);
    expect(await db.ledgerEntry.aggregate({ where: { orderId: s.order.id }, _sum: { amount: true } })).toMatchObject({ _sum: { amount: 40000 } });

    const history = await paymentHistory(s.order.id);
    expect(history).toEqual([{ purpose: "balance", amount: 40000, paidAt: new Date(NOW.getTime() + HOUR), late: false, refunded: false }]);
  });
});
