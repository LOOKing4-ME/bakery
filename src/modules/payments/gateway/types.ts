import type { Result } from "@/lib/result";

/**
 * GATEWAY_UNAVAILABLE: network, timeout, 5xx, bad credentials or an answer we cannot read — try again later.
 * GATEWAY_REJECTED: the gateway refused this request (4xx, unknown invoice or payment).
 */
export type GatewayError = "GATEWAY_UNAVAILABLE" | "GATEWAY_REJECTED";

export interface InvoiceRequest {
  /** Our reference, unique per invoice (sender_invoice_no). */
  ref: string;
  /** Whole tögrög, from the server-side quote. */
  amount: number;
  description: string;
  /** Where QPay calls when it is paid. Only a signal: we always check with the gateway. */
  callbackUrl: string;
  expiresAt: Date;
}

export interface GatewayInvoice {
  invoiceId: string;
  /** QR payload; render as a QR code when there is no image. */
  qrText: string;
  /** data: URL of the QR code, if the gateway sends one. */
  qrImage: string | null;
  shortUrl: string | null;
  /** Bank app deep links. */
  links: { name: string; logo: string; link: string }[];
}

export interface GatewayPayment {
  paymentId: string;
  amount: number;
  paidAt: Date;
}

export interface PaymentGateway {
  createInvoice(input: InvoiceRequest): Promise<Result<GatewayInvoice, GatewayError>>;
  /** The confirmed (paid) payments for an invoice. */
  checkInvoice(invoiceId: string): Promise<Result<{ payments: GatewayPayment[] }, GatewayError>>;
  refund(paymentId: string): Promise<Result<void, GatewayError>>;
  cancelInvoice(invoiceId: string): Promise<Result<void, GatewayError>>;
}
