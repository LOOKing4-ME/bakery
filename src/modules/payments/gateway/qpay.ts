import { z } from "zod";
import { err, ok, type Result } from "@/lib/result";
import type { GatewayError, GatewayInvoice, InvoiceRequest, PaymentGateway } from "./types";

// QPay merchant API v2. Field names follow QPay's public v2 documentation; check them against the sandbox
// before going live (SPEC-payments.md, open question 4).

export interface QPayConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  invoiceCode: string;
}

interface Deps {
  fetch: typeof fetch;
  now: () => Date;
}

const TIMEOUT_MS = 15_000;
const TOKEN_MARGIN_MS = 60_000;

const tokenSchema = z.object({ access_token: z.string().min(1), expires_in: z.number().positive() });
const invoiceSchema = z.object({
  invoice_id: z.string().min(1),
  qr_text: z.string(),
  qr_image: z.string().nullish(),
  qPay_shortUrl: z.string().nullish(),
  urls: z
    .array(z.object({ name: z.string(), description: z.string().nullish(), logo: z.string(), link: z.string() }))
    .nullish(),
});
const checkSchema = z.object({
  rows: z.array(
    z.object({
      payment_id: z.union([z.string(), z.number()]).transform(String),
      payment_status: z.string(),
      payment_amount: z.union([z.string(), z.number()]).transform(Number),
      payment_date: z.string(),
    }),
  ),
});

type Failure = { failed: GatewayError; status?: number };

export class QPayGateway implements PaymentGateway {
  private token: { value: string; expiresAt: number } | null = null;

  constructor(
    private readonly config: QPayConfig,
    private readonly deps: Deps = { fetch: (...a) => fetch(...a), now: () => new Date() },
  ) {}

  async createInvoice(input: InvoiceRequest): Promise<Result<GatewayInvoice, GatewayError>> {
    const r = await this.call("createInvoice", "POST", "/v2/invoice", {
      invoice_code: this.config.invoiceCode,
      sender_invoice_no: input.ref,
      invoice_receiver_code: "terminal",
      invoice_description: input.description,
      amount: input.amount,
      callback_url: input.callbackUrl,
    });
    if ("failed" in r) return err(r.failed);
    const parsed = invoiceSchema.safeParse(r.body);
    if (!parsed.success) return this.unreadable("createInvoice");
    const v = parsed.data;
    return ok({
      invoiceId: v.invoice_id,
      qrText: v.qr_text,
      qrImage: v.qr_image ? `data:image/png;base64,${v.qr_image}` : null,
      shortUrl: v.qPay_shortUrl ?? null,
      links: (v.urls ?? []).map((u) => ({ name: u.description || u.name, logo: u.logo, link: u.link })),
    });
  }

  async checkInvoice(invoiceId: string) {
    const r = await this.call("checkInvoice", "POST", "/v2/payment/check", {
      object_type: "INVOICE",
      object_id: invoiceId,
      offset: { page_number: 1, page_limit: 100 },
    });
    if ("failed" in r) return err(r.failed);
    const parsed = checkSchema.safeParse(r.body);
    if (!parsed.success) return this.unreadable("checkInvoice");
    const payments = parsed.data.rows
      .filter((row) => row.payment_status === "PAID")
      .map((row) => ({ paymentId: row.payment_id, amount: row.payment_amount, paidAt: new Date(row.payment_date) }));
    if (payments.some((p) => !Number.isFinite(p.amount) || Number.isNaN(p.paidAt.getTime()))) return this.unreadable("checkInvoice");
    return ok({ payments });
  }

  async refund(paymentId: string) {
    const r = await this.call("refund", "DELETE", `/v2/payment/refund/${encodeURIComponent(paymentId)}`);
    return "failed" in r ? err(r.failed) : ok(undefined);
  }

  async cancelInvoice(invoiceId: string) {
    const r = await this.call("cancelInvoice", "DELETE", `/v2/invoice/${encodeURIComponent(invoiceId)}`);
    return "failed" in r ? err(r.failed) : ok(undefined);
  }

  private unreadable(op: string): { ok: false; error: GatewayError } {
    console.error(`[qpay] ${op}: unexpected response shape`);
    return err("GATEWAY_UNAVAILABLE");
  }

  /** One authorised request; on 401 gets a fresh token and tries once more. */
  private async call(op: string, method: string, path: string, body?: unknown): Promise<{ body: unknown } | Failure> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await this.bearer(attempt > 0);
      if (!token) return this.fail(op, "GATEWAY_UNAVAILABLE");
      const res = await this.send(method, path, { authorization: `Bearer ${token}` }, body);
      if (!res) return this.fail(op, "GATEWAY_UNAVAILABLE");
      if (res.status === 401 && attempt === 0) continue;
      if (res.status >= 500 || res.status === 401) return this.fail(op, "GATEWAY_UNAVAILABLE", res.status);
      if (res.status >= 400) return this.fail(op, "GATEWAY_REJECTED", res.status);
      return { body: await res.json().catch(() => null) };
    }
    return this.fail(op, "GATEWAY_UNAVAILABLE");
  }

  private async bearer(fresh: boolean): Promise<string | null> {
    const now = this.deps.now().getTime();
    if (!fresh && this.token && this.token.expiresAt - TOKEN_MARGIN_MS > now) return this.token.value;
    this.token = null;
    const basic = Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString("base64");
    const res = await this.send("POST", "/v2/auth/token", { authorization: `Basic ${basic}` });
    if (!res || !res.ok) {
      console.error(`[qpay] auth/token failed${res ? ` (${res.status})` : ""}`);
      return null;
    }
    const parsed = tokenSchema.safeParse(await res.json().catch(() => null));
    if (!parsed.success) {
      console.error("[qpay] auth/token: unexpected response shape");
      return null;
    }
    // QPay sends expires_in as a Unix time in seconds; accept a duration in seconds too.
    const e = parsed.data.expires_in;
    const expiresAt = e > 1e9 ? e * 1000 : now + e * 1000;
    this.token = { value: parsed.data.access_token, expiresAt };
    return this.token.value;
  }

  private async send(method: string, path: string, headers: Record<string, string>, body?: unknown): Promise<Response | null> {
    try {
      return await this.deps.fetch(new URL(path, this.config.baseUrl).toString(), {
        method,
        headers: { ...headers, ...(body !== undefined && { "content-type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      console.error(`[qpay] ${method} ${path}: ${e instanceof Error ? e.name : "error"}`);
      return null;
    }
  }

  private fail(op: string, failed: GatewayError, status?: number): Failure {
    console.error(`[qpay] ${op} failed${status ? ` (${status})` : ""}`);
    return { failed, status };
  }
}
