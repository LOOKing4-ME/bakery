import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { CODE_ALPHABET } from "../custom-order/code";
import { openBakery } from "../identity/bakery";
import { memoryGateway } from "../payments/gateway";
import { disputeDetail, listDisputes } from "./disputes";
import { listOpenRefunds, recordManualRefund, retryRefund } from "./refunds";

const NOW = new Date("2026-11-23T02:00:00Z");

let seq = 0;
async function order(status: "handed_over" | "cancelled" = "handed_over") {
  seq += 1;
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: `Админ ${seq}`, slug: `av-shop-${seq}`, phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  const { user: customer } = await createUser({ name: "Сараа Батболд" });
  const o = await db.order.create({
    data: {
      code: `ADMV-${CODE_ALPHABET[seq % 31]}${CODE_ALPHABET[Math.floor(seq / 31) % 31]}23`,
      bakeryId: b.value.id,
      customerId: customer.id,
      kind: "custom",
      status,
      handedOverAt: NOW,
      eventDate: NOW,
      fulfillment: "pickup",
    },
  });
  return { order: o, owner, customer, bakeryId: b.value.id };
}

async function paidRefund(status: "failed" | "manual", amount = 40000) {
  const s = await order("cancelled");
  const inv = await memoryGateway.createInvoice({ ref: s.order.id, amount: 40000, description: "", callbackUrl: "http://x", expiresAt: NOW });
  if (!inv.ok) throw new Error(inv.error);
  const invoice = await db.invoice.create({ data: { orderId: s.order.id, purpose: "deposit", amount: 40000, qpayInvoiceId: inv.value.invoiceId, expiresAt: NOW, status: "paid" } });
  const g = memoryGateway.markPaid(inv.value.invoiceId, NOW);
  const payment = await db.payment.create({ data: { invoiceId: invoice.id, qpayPaymentId: g.paymentId, amount: 40000, paidAt: NOW } });
  const refund = await db.refund.create({ data: { paymentId: payment.id, amount, reason: "Тогооч цуцалсан", status } });
  return { ...s, refund };
}

const admin = async () => {
  const { user } = await createUser({ name: "Админ" });
  await db.user.update({ where: { id: user.id }, data: { isAdmin: true } });
  return { id: user.id, label: "Админ" };
};

beforeEach(async () => {
  await resetDatabase();
  memoryGateway.clear();
  await clearNotices();
});

describe("admin dispute views", () => {
  it("lists open disputes first", async () => {
    const a = await order();
    const b = await order();
    await db.dispute.create({ data: { orderId: a.order.id, customerId: a.customer.id, reason: "Хуучин маргаан", status: "rejected", createdAt: new Date(NOW.getTime() - 60_000) } });
    await db.dispute.create({ data: { orderId: b.order.id, customerId: b.customer.id, reason: "Шинэ маргаан" } });
    expect((await listDisputes()).map((d) => [d.code, d.status])).toEqual([
      [b.order.code, "open"],
      [a.order.code, "rejected"],
    ]);
  });

  it("shows the order and its chat, and logs that the admin read the chat", async () => {
    const s = await order();
    const d = await db.dispute.create({ data: { orderId: s.order.id, customerId: s.customer.id, reason: "Торт хагарсан ирсэн" } });
    await db.orderMessage.create({ data: { orderId: s.order.id, senderId: s.customer.id, body: "Хэзээ хүргэх вэ?", imageKeys: [] } });
    const who = await admin();
    const detail = await disputeDetail(who, d.id);
    expect(detail).toMatchObject({
      dispute: { id: d.id, reason: "Торт хагарсан ирсэн" },
      order: { code: s.order.code, customerName: "Сараа Батболд" },
      messages: [{ body: "Хэзээ хүргэх вэ?", from: "customer" }],
    });
    expect(await db.adminAction.findFirstOrThrow()).toMatchObject({ action: "view_order_chat", adminId: who.id, bakeryId: s.bakeryId, detail: s.order.code });
    expect(await db.orderRead.count()).toBe(0); // an admin reading does not mark anything read
    expect(await disputeDetail(who, "nope")).toBeNull();
  });
});

describe("refunds an admin settles", () => {
  it("lists failed and manual refunds only", async () => {
    const a = await paidRefund("failed");
    const b = await paidRefund("manual", 10000);
    await db.refund.create({ data: { paymentId: a.refund.paymentId, amount: 1, reason: "x", status: "done" } });
    const rows = await listOpenRefunds();
    expect(rows.map((r) => [r.code, r.status, r.amount]).sort()).toEqual([
      [a.order.code, "failed", 40000],
      [b.order.code, "manual", 10000],
    ].sort());
  });

  it("retries a failed refund through QPay; the customer is told when it goes through", async () => {
    const s = await paidRefund("failed");
    const who = await admin();
    memoryGateway.failNext("refund");
    expect(await retryRefund(who, s.refund.id, NOW)).toEqual({ ok: true, value: { status: "failed" } });
    expect(await notices()).toEqual([]);
    expect(await retryRefund(who, s.refund.id, NOW)).toEqual({ ok: true, value: { status: "done" } });
    expect(await notices()).toEqual([{ to: s.customer.phone, text: expect.stringContaining("40,000₮"), href: `/orders/${s.order.code}` }]);
    expect(await db.adminAction.count({ where: { action: "retry_refund" } })).toBe(2);
    expect(await retryRefund(who, s.refund.id, NOW)).toEqual({ ok: false, error: "NOT_OPEN" });
    const manual = await paidRefund("manual");
    expect(await retryRefund(who, manual.refund.id, NOW)).toEqual({ ok: false, error: "NOT_OPEN" });
  });

  it("records a refund made by hand, once", async () => {
    const s = await paidRefund("manual", 10000);
    const who = await admin();
    expect(await recordManualRefund(who, s.refund.id, { bankRef: "x" }, NOW)).toEqual({ ok: false, error: "INVALID_INPUT" });
    const both = await Promise.all([
      recordManualRefund(who, s.refund.id, { bankRef: "TX-R1" }, NOW),
      recordManualRefund(who, s.refund.id, { bankRef: "TX-R2" }, NOW),
    ]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.refund.findUniqueOrThrow({ where: { id: s.refund.id } })).toMatchObject({ status: "done", bankRef: expect.stringMatching(/^TX-R[12]$/) });
    expect(await db.adminAction.count({ where: { action: "record_manual_refund" } })).toBe(1);
    expect(await notices()).toEqual([{ to: s.customer.phone, text: expect.stringContaining("10,000₮"), href: `/orders/${s.order.code}` }]);
    expect(await recordManualRefund(who, "nope", { bankRef: "TX-R3" }, NOW)).toEqual({ ok: false, error: "NOT_OPEN" });
  });
});

describe("retry races", () => {
  it("asks QPay once when two admins retry at the same moment", async () => {
    const s = await paidRefund("failed");
    const who = await admin();
    const both = await Promise.all([retryRefund(who, s.refund.id, NOW), retryRefund(who, s.refund.id, NOW)]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(memoryGateway.refunded).toHaveLength(1);
  });
});
