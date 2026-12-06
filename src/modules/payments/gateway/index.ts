import { type Env, env } from "@/lib/env";
import { MemoryGateway } from "./memory";
import { QPayGateway } from "./qpay";
import type { PaymentGateway } from "./types";

export type { GatewayError, GatewayInvoice, GatewayPayment, InvoiceRequest, PaymentGateway } from "./types";
export { MemoryGateway } from "./memory";

// One per process, so the dev "pay" button, the check and the tests all see the same invoices.
const g = globalThis as unknown as { __memoryGateway?: MemoryGateway; __qpayGateway?: QPayGateway };
export const memoryGateway: MemoryGateway = (g.__memoryGateway ??= new MemoryGateway());

/** The gateway for this environment. Production must use QPay: the memory gateway would let anyone "pay". */
export function gatewayFor(e: Env): PaymentGateway {
  if (e.PAYMENT_GATEWAY === "memory") {
    if (e.NODE_ENV === "production") throw new Error("The memory payment gateway is not allowed in production (set PAYMENT_GATEWAY=qpay)");
    return memoryGateway;
  }
  return new QPayGateway({
    baseUrl: e.QPAY_BASE_URL!,
    clientId: e.QPAY_CLIENT_ID!,
    clientSecret: e.QPAY_CLIENT_SECRET!,
    invoiceCode: e.QPAY_INVOICE_CODE!,
  });
}

/** The process-wide gateway (keeps the QPay token cache between requests). */
export function paymentGateway(): PaymentGateway {
  const e = env();
  if (e.PAYMENT_GATEWAY === "memory") return gatewayFor(e);
  return (g.__qpayGateway ??= gatewayFor(e) as QPayGateway);
}
