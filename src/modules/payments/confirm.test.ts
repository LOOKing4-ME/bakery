import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import type { Viewer } from "../custom-order/access";
import { CODE_ALPHABET } from "../custom-order/code";
import { openBakery } from "../identity/bakery";
import { confirmInvoice } from "./confirm";
import { memoryGateway } from "./gateway";
import { openInvoice } from "./invoices";

// 10:00 on 22 Nov in Ulaanbaatar; the deposit is due 24 hours later.
const NOW = new Date("2026-11-22T02:00:00Z");
const DUE = new Date("2026-11-23T02:00:00Z");
const MIN = 60_000;

let seq = 0;
async function setup(status: "awaiting_deposit" | "awaiting_balance" = "awaiting_deposit", full = false) {
  seq += 1;
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: "Батлах бялуу", slug: `cf-shop-${seq}`, phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  const { user: customer } = await createUser();
  const order = await db.order.create({
    data: {
      code: `CNFM-${CODE_ALPHABET[seq % 31]}${CODE_ALPHABET[Math.floor(seq / 31) % 31]}23`,
      bakeryId: b.value.id,
      customerId: customer.id,
      kind: "custom",
      status,
      eventDate: new Date("2026-11-28T00:00:00Z"),
      fulfillment: "pickup",
      depositDueAt: DUE,
    },
  });
  const quote = await db.quote.create({ data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: full ? 100 : 50, deposit: full ? 80000 : 40000 } });
  await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
  const viewer = { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer;
  const inv = await openInvoice(viewer, order.code, status === "awaiting_deposit" ? "deposit" : "balance", NOW);
  if (!inv.ok) throw new Error(inv.error);
  const row = await db.invoice.findUniqueOrThrow({ where: { id: inv.value.id } });
  return { order, owner, customer, invoice: row };
}

const load = (id: string) => db.order.findUniqueOrThrow({ where: { id }, include: { events: { orderBy: { at: "asc" } } } });

beforeEach(async () => {
  await resetDatabase();
  memoryGateway.clear();
  await clearNotices();
});

describe("confirmInvoice", () => {
  it("does nothing until the gateway says the invoice is paid", async () => {
    const s = await setup();
    expect(await confirmInvoice(s.invoice.id, NOW)).toEqual({ ok: false, error: "NOT_PAID" });
    expect((await load(s.order.id)).status).toBe("awaiting_deposit");
    expect(await db.payment.count()).toBe(0);
  });

  it("records a paid deposit: payment, ledger, in_progress, one event, a notification to both", async () => {
    const s = await setup();
    const paidAt = new Date(NOW.getTime() + 5 * MIN);
    memoryGateway.markPaid(s.invoice.qpayInvoiceId, paidAt);
    expect(await confirmInvoice(s.invoice.id, new Date(NOW.getTime() + 6 * MIN))).toEqual({ ok: true, value: { outcome: "recorded" } });

    const order = await load(s.order.id);
    expect(order.status).toBe("in_progress");
    expect(order.events.at(-1)).toMatchObject({ from: "awaiting_deposit", to: "in_progress", actorId: null });
    expect(await db.invoice.findUniqueOrThrow({ where: { id: s.invoice.id } })).toMatchObject({ status: "paid" });
    expect(await db.payment.findFirstOrThrow()).toMatchObject({ invoiceId: s.invoice.id, amount: 40000, paidAt, late: false });
    expect(await db.ledgerEntry.findFirstOrThrow()).toMatchObject({ bakeryId: s.order.bakeryId, orderId: s.order.id, type: "deposit", amount: 40000 });
    expect((await notices()).map((m) => m.to).sort()).toEqual([s.customer.phone, s.owner.phone].sort());
    expect((await notices()).every((m) => m.text.includes(s.order.code) && m.text.includes("40,000₮"))).toBe(true);
  });

  it("calls a whole amount paid at once (ready-made products) the payment, not a deposit", async () => {
    const s = await setup("awaiting_deposit", true);
    memoryGateway.markPaid(s.invoice.qpayInvoiceId, NOW);
    expect((await confirmInvoice(s.invoice.id, NOW)).ok).toBe(true);
    const texts = Object.fromEntries((await notices()).map((m) => [m.to, m.text]));
    expect(texts[s.customer.phone!]).toBe(`Батлах бялуу: ${s.order.code} захиалгын төлбөр 80,000₮ төлөгдлөө. Тогооч бэлтгэж эхэлнэ.`);
    expect(texts[s.owner.phone!]).toBe(`${s.order.code} захиалгын төлбөр 80,000₮ орлоо. Захиалгыг бэлтгэж эхэлнэ үү.`);
  });

  it("records it once however often the callback and the check button arrive", async () => {
    const s = await setup();
    memoryGateway.markPaid(s.invoice.qpayInvoiceId, NOW);
    const results = await Promise.all([1, 2, 3, 4].map(() => confirmInvoice(s.invoice.id, NOW)));
    expect(results.filter((r) => r.ok && r.value.outcome === "recorded")).toHaveLength(1);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await confirmInvoice(s.invoice.id, NOW)).toEqual({ ok: true, value: { outcome: "already" } });
    expect(await db.payment.count()).toBe(1);
    expect(await db.ledgerEntry.count()).toBe(1);
    expect(await db.orderEvent.count({ where: { to: "in_progress" } })).toBe(1);
    expect((await notices())).toHaveLength(2);
  });

  it("refuses an amount that is not the invoice's, and records nothing", async () => {
    const s = await setup();
    memoryGateway.markPaid(s.invoice.qpayInvoiceId, NOW, 100);
    expect(await confirmInvoice(s.invoice.id, NOW)).toEqual({ ok: false, error: "AMOUNT_MISMATCH" });
    expect(await db.payment.count()).toBe(0);
    expect((await load(s.order.id)).status).toBe("awaiting_deposit");
  });

  it("is NOT_FOUND for an unknown invoice and passes on a gateway that is down", async () => {
    const s = await setup();
    expect(await confirmInvoice("nope", NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    memoryGateway.failNext("checkInvoice");
    expect(await confirmInvoice(s.invoice.id, NOW)).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
  });

  it("keeps a late deposit out of the order and the ledger, and refunds it", async () => {
    const s = await setup();
    memoryGateway.markPaid(s.invoice.qpayInvoiceId, new Date(DUE.getTime() + MIN));
    expect(await confirmInvoice(s.invoice.id, new Date(DUE.getTime() + 2 * MIN))).toEqual({ ok: true, value: { outcome: "late" } });

    const order = await load(s.order.id);
    expect(order.status).toBe("expired");
    const payment = await db.payment.findFirstOrThrow({ include: { refunds: true } });
    expect(payment).toMatchObject({ late: true, amount: 40000 });
    expect(payment.refunds).toEqual([expect.objectContaining({ amount: 40000, status: "done" })]);
    expect(memoryGateway.refunded).toEqual([payment.qpayPaymentId]);
    expect(await db.ledgerEntry.count()).toBe(0);
    expect((await notices())).toEqual([{ to: s.customer.phone, text: expect.stringContaining("буцаана"), href: expect.stringMatching(/^\/orders\/[2-9A-Z]{4}-[2-9A-Z]{4}$/) }]);
  });

  it("treats a payment after the customer cancelled as late too, and marks a failed refund for an admin", async () => {
    const s = await setup();
    await db.order.update({ where: { id: s.order.id }, data: { status: "cancelled", closedAt: NOW } });
    memoryGateway.markPaid(s.invoice.qpayInvoiceId, NOW);
    memoryGateway.failNext("refund");
    expect(await confirmInvoice(s.invoice.id, NOW)).toEqual({ ok: true, value: { outcome: "late" } });
    expect((await db.refund.findFirstOrThrow()).status).toBe("failed");
    expect((await load(s.order.id)).status).toBe("cancelled");
  });

  it("records a paid balance: ready, balance ledger entry", async () => {
    const s = await setup("awaiting_balance");
    memoryGateway.markPaid(s.invoice.qpayInvoiceId, NOW);
    expect(await confirmInvoice(s.invoice.id, NOW)).toEqual({ ok: true, value: { outcome: "recorded" } });
    expect((await load(s.order.id)).status).toBe("ready");
    expect(await db.ledgerEntry.findFirstOrThrow()).toMatchObject({ type: "balance", amount: 40000 });
    expect((await notices())).toHaveLength(2);
  });
});
