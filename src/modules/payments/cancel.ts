import { z } from "zod";
import { db } from "@/lib/db";
import { formatMnt } from "@/lib/money";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { type Viewer, loadOrderFor } from "../custom-order/access";
import { transition } from "../custom-order/state";
import { notifyBakeryOwner, notifyUser } from "../notifications/notify";
import { sendRefunds } from "./confirm";
import { type PaymentGateway, paymentGateway } from "./gateway";
import { signed } from "./ledger";
import { refundPlan } from "./refunds";

export type CancelPaidError = "NOT_FOUND" | "INVALID_INPUT" | "INVALID_TRANSITION" | "CONFLICT";

const reasonInput = z.object({ reason: z.string().trim().min(5).max(500) });

type Plan = { refundIds: string[]; refunded: number; kept: number; openInvoices: string[] };

/**
 * Cancels a paid order inside one transaction, under the same lock as payment confirmation: the order, its event,
 * open invoices (cancelled), refunds for what goes back and the matching ledger rows. Gateway calls happen after commit.
 */
async function cancelWithMoney(
  order: { id: string; bakeryId: string; status: Parameters<typeof transition>[0]["status"]; kind: Parameters<typeof transition>[0]["kind"] },
  by: "customer" | "baker",
  actorId: string,
  closedReason: string,
  reason: string | null,
  now: Date,
): Promise<Plan | null> {
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${order.id}`}))`;
      const { count } = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: { status: "cancelled", closedAt: now, closedReason },
      });
      if (count === 0) return null;
      await tx.orderEvent.create({ data: { orderId: order.id, from: order.status, to: "cancelled", actorId, reason, at: now } });

      const open = await tx.invoice.findMany({ where: { orderId: order.id, status: "open" }, select: { id: true, qpayInvoiceId: true } });
      await tx.invoice.updateMany({ where: { id: { in: open.map((i) => i.id) } }, data: { status: "cancelled" } });

      // Late payments were already refunded when they arrived and never reached the ledger.
      const paid = await tx.payment.findMany({ where: { invoice: { orderId: order.id }, late: false }, include: { invoice: { select: { purpose: true } } } });
      const plan = refundPlan(by, paid.map((p) => ({ id: p.id, purpose: p.invoice.purpose, amount: p.amount })));
      const refundIds: string[] = [];
      for (const r of plan.refunds) {
        const refund = await tx.refund.create({ data: { paymentId: r.paymentId, amount: r.amount, reason: closedReason } });
        await tx.ledgerEntry.create({
          data: { bakeryId: order.bakeryId, orderId: order.id, type: "refund", amount: signed("refund", r.amount), refundId: refund.id, at: now },
        });
        refundIds.push(refund.id);
      }
      if (plan.forfeit > 0) {
        await tx.ledgerEntry.create({ data: { bakeryId: order.bakeryId, orderId: order.id, type: "forfeit", amount: signed("forfeit", plan.forfeit), at: now } });
      }
      return {
        refundIds,
        refunded: plan.refunds.reduce((s, r) => s + r.amount, 0),
        kept: plan.forfeit,
        openInvoices: open.map((i) => i.qpayInvoiceId),
      };
    },
    { maxWait: 10_000, timeout: 30_000 },
  );
}

async function afterCommit(plan: Plan, gateway: PaymentGateway) {
  for (const id of plan.openInvoices) {
    const r = await gateway.cancelInvoice(id); // best effort: a payment that still arrives is refunded as late
    if (!r.ok) console.error("[payments] invoice cancel failed", { error: r.error });
  }
  await sendRefunds(plan.refundIds, gateway);
}

/** The тогооч cancels a paid order (until handover), with a reason. Everything the customer paid goes back. */
export async function bakerCancel(
  viewer: Viewer,
  code: string,
  input: unknown,
  now: Date = new Date(),
  gateway: PaymentGateway = paymentGateway(),
): Promise<Result<{ refunded: number }, CancelPaidError>> {
  const loaded = await loadOrderFor(viewer, code, now);
  if (!loaded || loaded.as !== "baker") return err("NOT_FOUND");
  const parsed = reasonInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { order } = loaded;
  if (!transition(order, "baker", "bakerCancel", now).ok) return err("INVALID_TRANSITION");
  const reason = parsed.data.reason;

  const plan = await cancelWithMoney(order, "baker", viewer.id, `Тогооч цуцалсан: ${reason}`, reason, now);
  if (!plan) return err("CONFLICT");
  await afterCommit(plan, gateway);
  await notifyUser(
    order.customerId,
    `${order.bakery.name}: ${order.code} захиалгыг тогооч цуцаллаа. Шалтгаан: ${reason}. Төлсөн ${formatMnt(plan.refunded)}-ийг буцаана.`,
    `/orders/${order.code}`,
  );
  return ok({ refunded: plan.refunded });
}

/** The customer cancels while the order is being made. The deposit stays with the тогооч. */
export async function cancelPaid(
  viewer: Viewer,
  code: string,
  now: Date = new Date(),
  gateway: PaymentGateway = paymentGateway(),
): Promise<Result<{ kept: number }, CancelPaidError>> {
  const loaded = await loadOrderFor(viewer, code, now);
  if (!loaded || loaded.as !== "customer") return err("NOT_FOUND");
  const { order } = loaded;
  if (!transition(order, "customer", "cancelPaid", now).ok) return err("INVALID_TRANSITION");

  const plan = await cancelWithMoney(order, "customer", viewer.id, "Захиалагч цуцалсан (урьдчилгаа буцаагдахгүй)", null, now);
  if (!plan) return err("CONFLICT");
  await afterCommit(plan, gateway);
  await notifyBakeryOwner(
    order.bakeryId,
    `${order.code} захиалгыг захиалагч цуцаллаа. Урьдчилгаа ${formatMnt(plan.kept)} танд үлдэнэ.`,
    `/dashboard/orders/${order.code}`,
  );
  return ok({ kept: plan.kept });
}
