import { randomUUID } from "node:crypto";
import { err, ok } from "@/lib/result";
import type { GatewayPayment, InvoiceRequest, PaymentGateway } from "./types";

type Op = "createInvoice" | "checkInvoice" | "refund" | "cancelInvoice";

/**
 * In-process gateway for tests, E2E and development. Nothing is paid until `markPaid` (the dev
 * "Төлсөн гэж дуурайх" button or a test) says so; the app then confirms it the same way as with QPay.
 */
export class MemoryGateway implements PaymentGateway {
  private readonly invoices = new Map<string, { input: InvoiceRequest; payments: GatewayPayment[]; cancelled: boolean }>();
  private readonly payments = new Set<string>();
  readonly refunded: string[] = [];
  private failing = new Set<Op>();

  /** The next call of `op` fails as if the gateway were down. */
  failNext(op: Op) {
    this.failing.add(op);
  }

  private fails(op: Op) {
    return this.failing.delete(op);
  }

  async createInvoice(input: InvoiceRequest) {
    if (this.fails("createInvoice")) return err("GATEWAY_UNAVAILABLE");
    const invoiceId = `mem-${randomUUID()}`;
    this.invoices.set(invoiceId, { input, payments: [], cancelled: false });
    return ok({ invoiceId, qrText: `memory:${invoiceId}`, qrImage: null, shortUrl: null, links: [] });
  }

  async checkInvoice(invoiceId: string) {
    if (this.fails("checkInvoice")) return err("GATEWAY_UNAVAILABLE");
    const inv = this.invoices.get(invoiceId);
    if (!inv) return err("GATEWAY_REJECTED");
    return ok({ payments: inv.payments.map((p) => ({ ...p })) });
  }

  async refund(paymentId: string) {
    if (this.fails("refund")) return err("GATEWAY_UNAVAILABLE");
    if (!this.payments.has(paymentId)) return err("GATEWAY_REJECTED");
    this.refunded.push(paymentId);
    return ok(undefined);
  }

  async cancelInvoice(invoiceId: string) {
    if (this.fails("cancelInvoice")) return err("GATEWAY_UNAVAILABLE");
    const inv = this.invoices.get(invoiceId);
    if (!inv) return err("GATEWAY_REJECTED");
    inv.cancelled = true;
    return ok(undefined);
  }

  /** Pays an invoice (by default its full amount). */
  markPaid(invoiceId: string, paidAt: Date = new Date(), amount?: number): GatewayPayment {
    const inv = this.invoices.get(invoiceId);
    if (!inv) throw new Error(`unknown memory invoice ${invoiceId}`);
    const payment = { paymentId: `mem-pay-${randomUUID()}`, amount: amount ?? inv.input.amount, paidAt };
    inv.payments.push(payment);
    this.payments.add(payment.paymentId);
    return payment;
  }

  clear() {
    this.invoices.clear();
    this.payments.clear();
    this.refunded.length = 0;
    this.failing.clear();
  }
}
