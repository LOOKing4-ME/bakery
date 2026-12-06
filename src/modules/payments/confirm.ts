import type { PaymentPurpose } from "@prisma/client";
import { db } from "@/lib/db";
import { formatMnt } from "@/lib/money";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { expireIfDue } from "../custom-order/expiry";
import { transition } from "../custom-order/state";
import { notifyBakeryOwner, notifyUser } from "../notifications/notify";
import { type GatewayError, type GatewayPayment, type PaymentGateway, paymentGateway } from "./gateway";
import { signed } from "./ledger";

export type ConfirmError = "NOT_FOUND" | "NOT_PAID" | "AMOUNT_MISMATCH" | GatewayError;
/** recorded: this call moved the order on · already: an earlier call did · late: paid after the order closed, refunded. */
export type ConfirmOutcome = "recorded" | "already" | "late";

const WAITS_FOR: Record<PaymentPurpose, "awaiting_deposit" | "awaiting_balance"> = { deposit: "awaiting_deposit", balance: "awaiting_balance" };
const COMMAND = { deposit: "depositPaid", balance: "balancePaid" } as const;

type Recorded = { outcome: ConfirmOutcome; refundIds: string[] };

/**
 * Asks the gateway whether an invoice is paid and, if so, records it once: Payment rows, the invoice, the ledger and
 * the order's next status with its event, in one transaction. A QPay callback and the customer's "Төлбөр шалгах"
 * both end up here; the callback's own content is never trusted. Money that arrives after the order has closed
 * (or after the deposit window) is kept out of the order and the ledger and sent back.
 */
export async function confirmInvoice(
  invoiceId: string,
  now: Date = new Date(),
  gateway: PaymentGateway = paymentGateway(),
): Promise<Result<{ outcome: ConfirmOutcome }, ConfirmError>> {
  const invoice = await db.invoice.findUnique({ where: { id: invoiceId }, include: { order: true } });
  if (!invoice) return err("NOT_FOUND");
  if (invoice.status === "paid") return ok({ outcome: "already" });

  const check = await gateway.checkInvoice(invoice.qpayInvoiceId);
  if (!check.ok) return err(check.error);
  const payments = check.value.payments;
  if (payments.length === 0) return err("NOT_PAID");
  const total = payments.reduce((s, p) => s + p.amount, 0);
  if (total !== invoice.amount || payments.some((p) => !Number.isInteger(p.amount) || p.amount <= 0)) {
    console.error("[payments] amount mismatch", { invoiceId, expected: invoice.amount, got: total });
    return err("AMOUNT_MISMATCH");
  }

  await expireIfDue(invoice.order, now); // a deposit window that has ended closes the order first

  const recorded = await db.$transaction(async (tx): Promise<Recorded> => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${invoice.orderId}`}))`;
    const fresh = await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { order: true } });
    if (fresh.status === "paid") return { outcome: "already", refundIds: [] };
    const order = fresh.order;

    const paidLast = Math.max(...payments.map((p) => p.paidAt.getTime()));
    const late =
      order.status !== WAITS_FOR[invoice.purpose] ||
      (invoice.purpose === "deposit" && order.depositDueAt !== null && paidLast > order.depositDueAt.getTime());

    await tx.invoice.update({ where: { id: invoice.id }, data: { status: "paid" } });
    const rows = await Promise.all(payments.map((p: GatewayPayment) =>
      tx.payment.create({ data: { invoiceId: invoice.id, qpayPaymentId: p.paymentId, amount: p.amount, paidAt: p.paidAt, late } }),
    ));

    if (late) {
      const refunds = await Promise.all(rows.map((r) =>
        tx.refund.create({ data: { paymentId: r.id, amount: r.amount, reason: "Захиалга хаагдсаны дараа төлөгдсөн" } }),
      ));
      return { outcome: "late", refundIds: refunds.map((r) => r.id) };
    }

    const t = transition(order, "system", COMMAND[invoice.purpose], now);
    if (!t.ok) throw new Error(`cannot record ${invoice.purpose} on a ${order.status} order`);
    const { count } = await tx.order.updateMany({ where: { id: order.id, status: t.value.from }, data: { status: t.value.to } });
    if (count === 0) throw new Error("order changed while recording a payment");
    await tx.orderEvent.create({ data: { orderId: order.id, from: t.value.from, to: t.value.to, actorId: null, at: now } });
    await tx.ledgerEntry.createMany({
      data: rows.map((r) => ({ bakeryId: order.bakeryId, orderId: order.id, type: invoice.purpose, amount: signed(invoice.purpose, r.amount), paymentId: r.id, at: now })),
    });
    return { outcome: "recorded", refundIds: [] };
  }, { maxWait: 10_000, timeout: 30_000 });

  if (recorded.outcome === "late") await sendRefunds(recorded.refundIds, gateway);
  if (recorded.outcome !== "already") await notify(invoice.order, invoice.purpose, invoice.amount, recorded.outcome);
  return ok({ outcome: recorded.outcome });
}

/** Asks the gateway to send money back; a refusal leaves the refund `failed` for an admin to settle by hand. */
export async function sendRefunds(refundIds: string[], gateway: PaymentGateway): Promise<void> {
  for (const id of refundIds) {
    const refund = await db.refund.findUniqueOrThrow({ where: { id }, include: { payment: true } });
    const r = await gateway.refund(refund.payment.qpayPaymentId);
    if (!r.ok) console.error("[payments] refund failed", { refundId: id, error: r.error });
    await db.refund.updateMany({ where: { id, status: "pending" }, data: { status: r.ok ? "done" : "failed" } });
  }
}

async function notify(
  order: { code: string; customerId: string; bakeryId: string; currentQuoteId: string | null },
  purpose: PaymentPurpose,
  amount: number,
  outcome: ConfirmOutcome,
) {
  const sum = formatMnt(amount);
  if (outcome === "late") {
    await notifyUser(order.customerId, `${order.code}: таны ${sum} төлбөр захиалга хаагдсаны дараа орсон тул буцаана.`, `/orders/${order.code}`);
    return;
  }
  const bakery = await db.bakery.findUniqueOrThrow({ where: { id: order.bakeryId }, select: { name: true } });
  // Ready-made products are paid in full at once: that is the payment, not a deposit.
  const quote = order.currentQuoteId ? await db.quote.findUnique({ where: { id: order.currentQuoteId }, select: { deposit: true, total: true } }) : null;
  if (purpose === "deposit" && quote && quote.deposit === quote.total) {
    await notifyUser(order.customerId, `${bakery.name}: ${order.code} захиалгын төлбөр ${sum} төлөгдлөө. Тогооч бэлтгэж эхэлнэ.`, `/orders/${order.code}`);
    await notifyBakeryOwner(order.bakeryId, `${order.code} захиалгын төлбөр ${sum} орлоо. Захиалгыг бэлтгэж эхэлнэ үү.`, `/dashboard/orders/${order.code}`);
  } else if (purpose === "deposit") {
    await notifyUser(order.customerId, `${bakery.name}: ${order.code} захиалгын урьдчилгаа ${sum} төлөгдлөө. Тогооч хийж эхэлнэ.`, `/orders/${order.code}`);
    await notifyBakeryOwner(order.bakeryId, `${order.code} захиалгын урьдчилгаа ${sum} орлоо. Захиалгыг хийж эхэлнэ үү.`, `/dashboard/orders/${order.code}`);
  } else {
    await notifyUser(order.customerId, `${bakery.name}: ${order.code} захиалгын үлдэгдэл ${sum} төлөгдлөө. Захиалга бэлэн.`, `/orders/${order.code}`);
    await notifyBakeryOwner(order.bakeryId, `${order.code} захиалгын үлдэгдэл ${sum} орлоо. Хүлээлгэж өгөх боломжтой.`, `/dashboard/orders/${order.code}`);
  }
}
