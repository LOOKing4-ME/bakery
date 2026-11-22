import type { PaymentPurpose } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { type Result, err } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { type Viewer, loadOrderFor } from "../custom-order/access";
import { type ConfirmError, type ConfirmOutcome, confirmInvoice } from "./confirm";
import { memoryGateway, paymentGateway } from "./gateway";

export type CheckError = ConfirmError | "NO_INVOICE";

/** "Төлбөр шалгах": the customer asks us to check with the gateway now (in case QPay's callback did not arrive). */
export async function checkPayment(
  viewer: Viewer,
  code: string,
  purpose: PaymentPurpose,
  now: Date = new Date(),
): Promise<Result<{ outcome: ConfirmOutcome }, CheckError>> {
  const loaded = await loadOrderFor(viewer, code, now);
  if (!loaded || loaded.as !== "customer") return err("NOT_FOUND");
  // The latest unpaid invoice for this part of the order: open, or run out (a late payment is still recorded and refunded).
  const invoice = await db.invoice.findFirst({
    where: { orderId: loaded.order.id, purpose, status: { in: ["open", "expired"] } },
    orderBy: { createdAt: "desc" },
  });
  if (!invoice) return err("NO_INVOICE");
  return confirmInvoice(invoice.id, now, paymentGateway());
}

/** Whether this server may pretend payments arrived: only with the memory gateway, never in production. */
export function canSimulatePayments(): boolean {
  const e = env();
  return e.PAYMENT_GATEWAY === "memory" && e.NODE_ENV !== "production";
}

/**
 * Development and E2E only ("Төлсөн гэж дуурайх"): pays the open invoice in the memory gateway, then confirms it
 * exactly as a real payment would be. NOT_FOUND wherever real money is involved.
 */
export async function simulatePayment(
  viewer: Viewer,
  code: string,
  purpose: PaymentPurpose,
  now: Date = new Date(),
): Promise<Result<{ outcome: ConfirmOutcome }, CheckError>> {
  if (!canSimulatePayments()) return err("NOT_FOUND");
  const loaded = await loadOrderFor(viewer, code, now);
  if (!loaded || loaded.as !== "customer") return err("NOT_FOUND");
  const invoice = await db.invoice.findFirst({
    where: { orderId: loaded.order.id, purpose, status: "open", expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!invoice) return err("NO_INVOICE");
  memoryGateway.markPaid(invoice.qpayInvoiceId, now);
  return confirmInvoice(invoice.id, now, memoryGateway);
}
