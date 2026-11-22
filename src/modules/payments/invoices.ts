import { randomUUID } from "node:crypto";
import type { Invoice, PaymentPurpose } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { consumeRateLimit } from "@/lib/rate-limit";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { type Viewer, loadOrderFor } from "../custom-order/access";
import { type GatewayError, type PaymentGateway, paymentGateway } from "./gateway";

export const INVOICE_LIMITS = { perWindow: 10, windowSec: 600 } as const;
const DAY_MS = 86_400_000;
const UB_OFFSET_MS = 8 * 3_600_000;

export type InvoiceError = "NOT_FOUND" | "INVALID_TRANSITION" | "RATE_LIMITED" | GatewayError;

export interface InvoiceView {
  id: string;
  purpose: PaymentPurpose;
  amount: number;
  status: Invoice["status"];
  expiresAt: Date;
  qrText: string;
  qrImage: string | null;
  shortUrl: string | null;
  links: { name: string; logo: string; link: string }[];
}

const view = (i: Invoice): InvoiceView => ({
  id: i.id,
  purpose: i.purpose,
  amount: i.amount,
  status: i.status,
  expiresAt: i.expiresAt,
  qrText: i.qrText,
  qrImage: i.qrImage,
  shortUrl: i.shortUrl,
  links: Array.isArray(i.links) ? (i.links as InvoiceView["links"]) : [],
});

/** The open, unexpired invoice for this part of the order, if any. */
export async function currentInvoice(orderId: string, purpose: PaymentPurpose, now: Date = new Date()): Promise<InvoiceView | null> {
  const i = await db.invoice.findFirst({
    where: { orderId, purpose, status: "open", expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  return i ? view(i) : null;
}

/** Where QPay calls when an invoice is paid. Only a signal: confirmInvoice always checks with the gateway. */
function callbackUrl(invoiceId: string): string {
  const e = env();
  const url = new URL("/api/payments/qpay/callback", e.APP_URL);
  url.searchParams.set("invoice", invoiceId);
  if (e.QPAY_CALLBACK_SECRET) url.searchParams.set("token", e.QPAY_CALLBACK_SECRET);
  return url.toString();
}

/**
 * The customer asks to pay the deposit (awaiting_deposit) or the balance (awaiting_balance). Amounts come only
 * from the order's quote. One open invoice per order and purpose: a second click, or many at once, gets the same one.
 */
export async function openInvoice(
  viewer: Viewer,
  code: string,
  purpose: PaymentPurpose,
  now: Date = new Date(),
  gateway: PaymentGateway = paymentGateway(),
): Promise<Result<InvoiceView, InvoiceError>> {
  const loaded = await loadOrderFor(viewer, code, now); // expires a due order first
  if (!loaded || loaded.as !== "customer") return err("NOT_FOUND");
  const { order } = loaded;
  const quote = order.currentQuote;
  if (!quote) return err("INVALID_TRANSITION");

  let amount: number;
  let expiresAt: Date;
  if (purpose === "deposit") {
    if (order.status !== "awaiting_deposit" || !order.depositDueAt || order.depositDueAt <= now) return err("INVALID_TRANSITION");
    amount = quote.deposit;
    expiresAt = order.depositDueAt;
  } else {
    if (order.status !== "awaiting_balance") return err("INVALID_TRANSITION");
    amount = quote.total - quote.deposit;
    expiresAt = new Date(order.eventDate.getTime() + DAY_MS - UB_OFFSET_MS); // end of the event day in UB
    if (expiresAt <= now) return err("INVALID_TRANSITION");
  }
  if (amount <= 0) return err("INVALID_TRANSITION");

  const existing = await currentInvoice(order.id, purpose, now);
  if (existing) return ok(existing);

  const limit = await consumeRateLimit(`payments:invoice:${viewer.id}`, INVOICE_LIMITS.perWindow, INVOICE_LIMITS.windowSec, now);
  if (!limit.allowed) return err("RATE_LIMITED");

  return db.$transaction(
    async (tx): Promise<Result<InvoiceView, InvoiceError>> => {
      // One request per order at a time; the others wait here and then find the invoice this one made.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${order.id}`}))`;
      await tx.invoice.updateMany({ where: { orderId: order.id, purpose, status: "open", expiresAt: { lte: now } }, data: { status: "expired" } });
      const open = await tx.invoice.findFirst({ where: { orderId: order.id, purpose, status: "open" }, orderBy: { createdAt: "desc" } });
      if (open) return ok(view(open));

      const id = randomUUID();
      const created = await gateway.createInvoice({
        ref: id,
        amount,
        description: `${order.code} ${purpose === "deposit" ? "урьдчилгаа" : "үлдэгдэл"}`,
        callbackUrl: callbackUrl(id),
        expiresAt,
      });
      if (!created.ok) return err(created.error);
      const g = created.value;
      const row = await tx.invoice.create({
        data: {
          id,
          orderId: order.id,
          purpose,
          amount,
          qpayInvoiceId: g.invoiceId,
          expiresAt,
          qrText: g.qrText,
          qrImage: g.qrImage,
          shortUrl: g.shortUrl,
          links: g.links,
        },
      });
      return ok(view(row));
    },
    { maxWait: 10_000, timeout: 30_000 },
  );
}
