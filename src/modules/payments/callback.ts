import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { confirmInvoice } from "./confirm";
import type { PaymentGateway } from "./gateway";

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * QPay's callback for one invoice. Only a signal: the payment is confirmed with the gateway, never from the request.
 * 404: wrong token or unknown invoice · 503: gateway down (QPay may call again) · 200 otherwise.
 */
export async function handleQPayCallback(
  invoiceId: string | null,
  token: string | null,
  now: Date = new Date(),
  gateway?: PaymentGateway,
): Promise<{ status: number; body: string }> {
  const secret = env().QPAY_CALLBACK_SECRET;
  if (secret && !same(token ?? "", secret)) return { status: 404, body: "Not found" };
  if (!invoiceId) return { status: 404, body: "Not found" };
  const r = await confirmInvoice(invoiceId, now, gateway);
  if (!r.ok) {
    if (r.error === "NOT_FOUND") return { status: 404, body: "Not found" };
    if (r.error === "GATEWAY_UNAVAILABLE") return { status: 503, body: "Try again" };
    return { status: 200, body: r.error }; // NOT_PAID, AMOUNT_MISMATCH (logged), GATEWAY_REJECTED
  }
  return { status: 200, body: "SUCCESS" };
}
