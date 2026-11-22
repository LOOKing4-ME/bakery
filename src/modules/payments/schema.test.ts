import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";

// P1: the tables payments writes, and the guarantees the database itself gives.
async function order() {
  const { user: owner } = await createUser();
  const { user: customer } = await createUser();
  const bakery = await db.bakery.create({ data: { ownerId: owner.id, name: "Төлбөр", slug: "pay-schema", phone: "+97699110000" } });
  const o = await db.order.create({
    data: {
      code: "PAYS-2345",
      bakeryId: bakery.id,
      customerId: customer.id,
      kind: "custom",
      status: "awaiting_deposit",
      eventDate: new Date("2026-12-01T00:00:00Z"),
      fulfillment: "pickup",
    },
  });
  return { owner, bakery, order: o };
}

beforeEach(resetDatabase);

describe("payments schema", () => {
  it("records one payment per QPay payment id", async () => {
    const s = await order();
    const invoice = await db.invoice.create({
      data: { orderId: s.order.id, purpose: "deposit", amount: 40000, qpayInvoiceId: "inv-1", expiresAt: new Date("2026-11-19T00:00:00Z") },
    });
    expect(invoice.status).toBe("open");
    await db.payment.create({ data: { invoiceId: invoice.id, qpayPaymentId: "pay-1", amount: 40000, paidAt: new Date() } });
    await expect(db.payment.create({ data: { invoiceId: invoice.id, qpayPaymentId: "pay-1", amount: 40000, paidAt: new Date() } })).rejects.toThrow();
    await expect(
      db.invoice.create({ data: { orderId: s.order.id, purpose: "deposit", amount: 40000, qpayInvoiceId: "inv-1", expiresAt: new Date() } }),
    ).rejects.toThrow();
  });

  it("keeps a signed ledger per bakery, with refunds and payouts", async () => {
    const s = await order();
    const invoice = await db.invoice.create({
      data: { orderId: s.order.id, purpose: "deposit", amount: 50000, qpayInvoiceId: "inv-2", expiresAt: new Date() },
    });
    const payment = await db.payment.create({ data: { invoiceId: invoice.id, qpayPaymentId: "pay-2", amount: 50000, paidAt: new Date() } });
    const refund = await db.refund.create({ data: { paymentId: payment.id, amount: 10000, reason: "Тогооч цуцалсан" } });
    expect(refund.status).toBe("pending");
    const payout = await db.payout.create({ data: { bakeryId: s.bakery.id, amount: 40000, bankRef: "TX-1", adminId: s.owner.id } });
    await db.ledgerEntry.createMany({
      data: [
        { bakeryId: s.bakery.id, orderId: s.order.id, type: "deposit", amount: 50000, paymentId: payment.id },
        { bakeryId: s.bakery.id, orderId: s.order.id, type: "refund", amount: -10000, refundId: refund.id },
        { bakeryId: s.bakery.id, orderId: s.order.id, type: "forfeit", amount: 0 },
        { bakeryId: s.bakery.id, type: "payout", amount: -40000, payoutId: payout.id },
      ],
    });
    const sum = await db.ledgerEntry.aggregate({ where: { bakeryId: s.bakery.id }, _sum: { amount: true } });
    expect(sum._sum.amount).toBe(0);
  });

  it("refuses wrong signs and amounts that are not positive", async () => {
    const s = await order();
    for (const [type, amount] of [["deposit", -1], ["balance", 0], ["refund", 5], ["payout", 5], ["forfeit", 1]] as const) {
      await expect(db.ledgerEntry.create({ data: { bakeryId: s.bakery.id, type, amount } })).rejects.toThrow();
    }
    await expect(
      db.invoice.create({ data: { orderId: s.order.id, purpose: "deposit", amount: 0, qpayInvoiceId: "inv-0", expiresAt: new Date() } }),
    ).rejects.toThrow();
    await expect(db.payout.create({ data: { bakeryId: s.bakery.id, amount: -1, bankRef: "TX", adminId: s.owner.id } })).rejects.toThrow();
  });

  it("never lets a payment, payout or ledger row be changed or deleted", async () => {
    const s = await order();
    const invoice = await db.invoice.create({
      data: { orderId: s.order.id, purpose: "deposit", amount: 40000, qpayInvoiceId: "inv-3", expiresAt: new Date() },
    });
    const payment = await db.payment.create({ data: { invoiceId: invoice.id, qpayPaymentId: "pay-3", amount: 40000, paidAt: new Date() } });
    const payout = await db.payout.create({ data: { bakeryId: s.bakery.id, amount: 1000, bankRef: "TX-3", adminId: s.owner.id } });
    const entry = await db.ledgerEntry.create({ data: { bakeryId: s.bakery.id, type: "deposit", amount: 40000, paymentId: payment.id } });

    await expect(db.payment.update({ where: { id: payment.id }, data: { amount: 1 } })).rejects.toThrow(/append-only/);
    await expect(db.payment.delete({ where: { id: payment.id } })).rejects.toThrow(/append-only/);
    await expect(db.payout.update({ where: { id: payout.id }, data: { bankRef: "X" } })).rejects.toThrow(/append-only/);
    await expect(db.ledgerEntry.update({ where: { id: entry.id }, data: { amount: 1 } })).rejects.toThrow(/append-only/);
    await expect(db.ledgerEntry.deleteMany({ where: { bakeryId: s.bakery.id } })).rejects.toThrow(/append-only/);
    // An invoice and a refund do change status.
    await db.invoice.update({ where: { id: invoice.id }, data: { status: "paid" } });
  });

  it("knows the paid order statuses and when an order was handed over", async () => {
    const s = await order();
    const at = new Date("2026-12-01T05:00:00Z");
    for (const status of ["in_progress", "awaiting_balance", "ready", "handed_over"] as const) {
      await db.order.update({ where: { id: s.order.id }, data: { status } });
    }
    await db.order.update({ where: { id: s.order.id }, data: { handedOverAt: at } });
    expect(await db.order.findUniqueOrThrow({ where: { id: s.order.id } })).toMatchObject({ status: "handed_over", handedOverAt: at });
  });
});
