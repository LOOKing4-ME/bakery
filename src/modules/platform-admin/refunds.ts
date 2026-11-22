import type { RefundStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { formatMnt } from "@/lib/money";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { notifyUser } from "../notifications/notify";
import { type PaymentGateway, paymentGateway } from "../payments/gateway";
import type { Admin } from "./disputes";

// Refunds an admin settles (SPEC-platform-admin.md): QPay refused them (failed) or QPay cannot do them (manual, partial).

export interface OpenRefund {
  id: string;
  code: string;
  amount: number;
  reason: string;
  status: RefundStatus;
  createdAt: Date;
}

export async function listOpenRefunds(): Promise<OpenRefund[]> {
  const rows = await db.refund.findMany({
    where: { status: { in: ["failed", "manual"] } },
    orderBy: { createdAt: "asc" },
    include: { payment: { select: { invoice: { select: { order: { select: { code: true } } } } } } },
  });
  return rows.map((r) => ({ id: r.id, code: r.payment.invoice.order.code, amount: r.amount, reason: r.reason, status: r.status, createdAt: r.createdAt }));
}

async function refundContext(refundId: string) {
  return db.refund.findUnique({
    where: { id: refundId },
    include: { payment: { select: { qpayPaymentId: true, invoice: { select: { order: { select: { code: true, customerId: true, bakeryId: true } } } } } } },
  });
}

const tellCustomer = (order: { code: string; customerId: string }, amount: number, bankRef?: string) =>
  notifyUser(
    order.customerId,
    `${order.code}: ${formatMnt(amount)}-ийг танд буцаалаа.${bankRef ? ` Гүйлгээний дугаар: ${bankRef}.` : ""}`,
    `/orders/${order.code}`,
  );

export type RefundActionError = "NOT_OPEN" | "INVALID_INPUT";

/** Asks QPay again for a refund it refused. Each try is logged; the customer hears when it goes through. */
export async function retryRefund(
  admin: Admin,
  refundId: string,
  now: Date = new Date(),
  gateway: PaymentGateway = paymentGateway(),
): Promise<Result<{ status: "done" | "failed" }, RefundActionError>> {
  const refund = await refundContext(refundId);
  if (!refund || refund.status !== "failed") return err("NOT_OPEN");
  const order = refund.payment.invoice.order;
  // Claim it first, so two admins clicking at once cannot ask QPay twice.
  const claimed = await db.refund.updateMany({ where: { id: refundId, status: "failed" }, data: { status: "pending" } });
  if (claimed.count === 0) return err("NOT_OPEN");
  const r = await gateway.refund(refund.payment.qpayPaymentId);
  const status = r.ok ? "done" : "failed";
  await db.$transaction(async (tx) => {
    await tx.refund.updateMany({ where: { id: refundId, status: "pending" }, data: { status } });
    await tx.adminAction.create({
      data: { adminId: admin.id, adminLabel: admin.label, bakeryId: order.bakeryId, action: "retry_refund", detail: `${order.code} ${status}`, createdAt: now },
    });
  });
  if (r.ok) await tellCustomer(order, refund.amount);
  return ok({ status });
}

const manualInput = z.object({ bankRef: z.string().trim().min(3).max(64) });

/** Records a refund the admin paid back by hand at the bank (manual, or one QPay keeps refusing). Once only. */
export async function recordManualRefund(
  admin: Admin,
  refundId: string,
  input: unknown,
  now: Date = new Date(),
): Promise<Result<null, RefundActionError>> {
  const parsed = manualInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const refund = await refundContext(refundId);
  if (!refund) return err("NOT_OPEN");
  const order = refund.payment.invoice.order;
  const done = await db.$transaction(async (tx) => {
    const { count } = await tx.refund.updateMany({
      where: { id: refundId, status: { in: ["failed", "manual"] } },
      data: { status: "done", bankRef: parsed.data.bankRef },
    });
    if (count === 0) return false;
    await tx.adminAction.create({
      data: {
        adminId: admin.id,
        adminLabel: admin.label,
        bakeryId: order.bakeryId,
        action: "record_manual_refund",
        detail: `${order.code} ${refund.amount} ${parsed.data.bankRef}`,
        createdAt: now,
      },
    });
    return true;
  });
  if (!done) return err("NOT_OPEN");
  await tellCustomer(order, refund.amount, parsed.data.bankRef);
  return ok(null);
}
