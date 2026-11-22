import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import type { Viewer } from "../custom-order/access";
import { CODE_ALPHABET } from "../custom-order/code";
import { openBakery } from "../identity/bakery";
import { bakerCancel, cancelPaid } from "./cancel";
import { confirmInvoice } from "./confirm";
import { markReady } from "./fulfil";
import { memoryGateway } from "./gateway";
import { openInvoice } from "./invoices";

const NOW = new Date("2026-11-23T02:00:00Z");
const MIN = 60_000;
const later = (m: number) => new Date(NOW.getTime() + m * MIN);

let seq = 0;
/** An order whose deposit (40,000₮) is paid through the memory gateway: in_progress. */
async function paidOrder() {
  seq += 1;
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: "Цуцлах бялуу", slug: `cn-shop-${seq}`, phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  const { user: customer } = await createUser();
  const order = await db.order.create({
    data: {
      code: `CNCN-${CODE_ALPHABET[seq % 31]}${CODE_ALPHABET[Math.floor(seq / 31) % 31]}23`,
      bakeryId: b.value.id,
      customerId: customer.id,
      kind: "custom",
      status: "awaiting_deposit",
      eventDate: new Date("2026-11-28T00:00:00Z"),
      fulfillment: "pickup",
      depositDueAt: new Date("2026-11-24T02:00:00Z"),
    },
  });
  const quote = await db.quote.create({ data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: 50, deposit: 40000 } });
  await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
  const viewer = { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer;
  const baker = { id: owner.id, bakeryId: b.value.id, roles: ["customer", "baker"] } as Viewer;
  await pay(viewer, order.code, "deposit", NOW);
  await clearNotices();
  return { order, owner, customer, viewer, baker };
}

async function pay(viewer: Viewer, code: string, purpose: "deposit" | "balance", at: Date) {
  const inv = await openInvoice(viewer, code, purpose, at);
  if (!inv.ok) throw new Error(inv.error);
  memoryGateway.markPaid((await db.invoice.findUniqueOrThrow({ where: { id: inv.value.id } })).qpayInvoiceId, at);
  const r = await confirmInvoice(inv.value.id, at);
  if (!r.ok) throw new Error(r.error);
}

const ledgerSum = async (orderId: string) => (await db.ledgerEntry.aggregate({ where: { orderId }, _sum: { amount: true } }))._sum.amount ?? 0;

beforeEach(async () => {
  await resetDatabase();
  memoryGateway.clear();
});

describe("bakerCancel", () => {
  it("cancels a paid order with a reason and gives the deposit back", async () => {
    const s = await paidOrder();
    expect(await bakerCancel(s.baker, s.order.code, { reason: "Тоног төхөөрөмж эвдэрсэн" }, later(10))).toEqual({
      ok: true,
      value: { refunded: 40000 },
    });
    const order = await db.order.findUniqueOrThrow({ where: { id: s.order.id }, include: { events: { orderBy: { at: "asc" } } } });
    expect(order).toMatchObject({ status: "cancelled", closedAt: later(10) });
    expect(order.closedReason).toContain("Тоног төхөөрөмж эвдэрсэн");
    expect(order.events.at(-1)).toMatchObject({ from: "in_progress", to: "cancelled", actorId: s.owner.id, reason: "Тоног төхөөрөмж эвдэрсэн" });
    const refund = await db.refund.findFirstOrThrow();
    expect(refund).toMatchObject({ amount: 40000, status: "done" });
    expect(memoryGateway.refunded).toHaveLength(1);
    expect(await ledgerSum(s.order.id)).toBe(0);
    expect(await notices()).toEqual([
      { to: s.customer.phone, text: expect.stringMatching(/цуцаллаа.*Тоног төхөөрөмж эвдэрсэн.*40,000₮-ийг буцаана/), href: `/orders/${s.order.code}` },
    ]);
  });

  it("gives back the balance too once it was paid, and closes an open invoice", async () => {
    const s = await paidOrder();
    await markReady(s.baker, s.order.code, later(5));
    await pay(s.viewer, s.order.code, "balance", later(6));
    expect((await db.order.findUniqueOrThrow({ where: { id: s.order.id } })).status).toBe("ready");
    expect(await bakerCancel(s.baker, s.order.code, { reason: "Хүргэж чадахгүй боллоо" }, later(10))).toEqual({ ok: true, value: { refunded: 80000 } });
    expect(await db.refund.count()).toBe(2);
    expect(await ledgerSum(s.order.id)).toBe(0);

    const t = await paidOrder();
    await markReady(t.baker, t.order.code, later(5));
    await openInvoice(t.viewer, t.order.code, "balance", later(6));
    expect((await bakerCancel(t.baker, t.order.code, { reason: "Хүргэж чадахгүй боллоо" }, later(10))).ok).toBe(true);
    expect(await db.invoice.count({ where: { orderId: t.order.id, status: "open" } })).toBe(0);
  });

  it("needs a reason, is NOT_FOUND for others, and cannot cancel after handover", async () => {
    const s = await paidOrder();
    expect(await bakerCancel(s.baker, s.order.code, { reason: "үгүй" }, NOW)).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await bakerCancel(s.viewer, s.order.code, { reason: "Тоног төхөөрөмж" }, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    await db.order.update({ where: { id: s.order.id }, data: { status: "handed_over" } });
    expect(await bakerCancel(s.baker, s.order.code, { reason: "Тоног төхөөрөмж" }, NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });

  it("keeps the cancellation when QPay refuses the refund: the refund waits for an admin", async () => {
    const s = await paidOrder();
    memoryGateway.failNext("refund");
    expect((await bakerCancel(s.baker, s.order.code, { reason: "Тоног төхөөрөмж эвдэрсэн" }, NOW)).ok).toBe(true);
    expect((await db.refund.findFirstOrThrow()).status).toBe("failed");
    expect((await db.order.findUniqueOrThrow({ where: { id: s.order.id } })).status).toBe("cancelled");
  });
});

describe("cancelPaid (the customer)", () => {
  it("cancels while it is being made; the deposit stays with the тогооч", async () => {
    const s = await paidOrder();
    expect(await cancelPaid(s.viewer, s.order.code, later(10))).toEqual({ ok: true, value: { kept: 40000 } });
    expect(await db.order.findUniqueOrThrow({ where: { id: s.order.id } })).toMatchObject({ status: "cancelled", closedAt: later(10) });
    expect(await db.refund.count()).toBe(0);
    expect(await db.ledgerEntry.findMany({ where: { orderId: s.order.id }, orderBy: { at: "asc" }, select: { type: true, amount: true } })).toEqual([
      { type: "deposit", amount: 40000 },
      { type: "forfeit", amount: 0 },
    ]);
    expect(await notices()).toEqual([
      { to: s.owner.phone, text: expect.stringMatching(/захиалагч цуцаллаа.*40,000₮ танд үлдэнэ/), href: `/dashboard/orders/${s.order.code}` },
    ]);
  });

  it("is refused once the тогооч has marked it ready, and NOT_FOUND for the тогооч", async () => {
    const s = await paidOrder();
    expect(await cancelPaid(s.baker, s.order.code, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    await markReady(s.baker, s.order.code, later(1));
    expect(await cancelPaid(s.viewer, s.order.code, later(2))).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });

  it("races the тогооч's ready button: exactly one wins", async () => {
    for (let round = 0; round < 4; round++) {
      await resetDatabase();
      const s = await paidOrder();
      const [cancel, ready] = await Promise.all([cancelPaid(s.viewer, s.order.code, later(1)), markReady(s.baker, s.order.code, later(1))]);
      expect([cancel.ok, ready.ok].filter(Boolean)).toHaveLength(1);
      expect(await db.ledgerEntry.count({ where: { orderId: s.order.id, type: "forfeit" } })).toBe(cancel.ok ? 1 : 0);
    }
  });
});

describe("cancel edge cases", () => {
  it("still cancels when QPay will not cancel the open invoice (a late payment is refunded anyway)", async () => {
    const s = await paidOrder();
    await markReady(s.baker, s.order.code, later(1));
    await openInvoice(s.viewer, s.order.code, "balance", later(2));
    memoryGateway.failNext("cancelInvoice");
    const log = (await import("vitest")).vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await bakerCancel(s.baker, s.order.code, { reason: "Тоног төхөөрөмж эвдэрсэн" }, later(3))).ok).toBe(true);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("cancels once when the customer clicks twice at once", async () => {
    const s = await paidOrder();
    // Two clicks at once: one cancels, the other finds the order already moved.
    await Promise.all([cancelPaid(s.viewer, s.order.code, later(1)), cancelPaid(s.viewer, s.order.code, later(1))]).then((rs) => {
      expect(rs.filter((r) => r.ok)).toHaveLength(1);
      expect(rs.filter((r) => !r.ok).map((r) => !r.ok && r.error)).toEqual([expect.stringMatching(/CONFLICT|INVALID_TRANSITION/)]);
    });
  });
});
