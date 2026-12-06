import type { PaymentPurpose } from "@prisma/client";

export interface PaidPart {
  id: string;
  purpose: PaymentPurpose;
  amount: number;
}

export interface RefundPlan {
  refunds: { paymentId: string; amount: number }[];
  /** ₮ of deposit the тогооч keeps (customer cancelled). */
  forfeit: number;
}

/**
 * Pure: what goes back when a paid order is cancelled (SPEC-payments.md). The тогооч cancels → everything back.
 * The customer cancels → the deposit stays with the тогооч; any balance goes back. Late payments are refunded
 * separately, in full.
 */
export function refundPlan(cancelledBy: "customer" | "baker", payments: readonly PaidPart[]): RefundPlan {
  const back = cancelledBy === "baker" ? payments : payments.filter((p) => p.purpose !== "deposit");
  const forfeit = cancelledBy === "customer" ? payments.filter((p) => p.purpose === "deposit").reduce((s, p) => s + p.amount, 0) : 0;
  return { refunds: back.map((p) => ({ paymentId: p.id, amount: p.amount })), forfeit };
}
