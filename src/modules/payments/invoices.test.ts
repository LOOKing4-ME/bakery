import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import type { Viewer } from "../custom-order/access";
import { CODE_ALPHABET } from "../custom-order/code";
import { openBakery } from "../identity/bakery";
import { memoryGateway } from "./gateway";
import { currentInvoice, INVOICE_LIMITS, openInvoice } from "./invoices";

// 10:00 on 22 Nov in Ulaanbaatar.
const NOW = new Date("2026-11-22T02:00:00Z");
const DUE = new Date("2026-11-23T02:00:00Z");

let seq = 0;
async function setup(status: "awaiting_deposit" | "quoted" | "awaiting_balance" = "awaiting_deposit") {
  seq += 1;
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: "Төлбөрийн бялуу", slug: `inv-shop-${seq}`, phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  const { user: customer } = await createUser();
  const order = await db.order.create({
    data: {
      code: `PAYD-${CODE_ALPHABET[seq % 31]}${CODE_ALPHABET[Math.floor(seq / 31) % 31]}23`,
      bakeryId: b.value.id,
      customerId: customer.id,
      kind: "custom",
      status,
      eventDate: new Date("2026-11-28T00:00:00Z"),
      fulfillment: "pickup",
      depositDueAt: status === "quoted" ? null : DUE,
    },
  });
  const quote = await db.quote.create({
    data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: 50, deposit: 40000 },
  });
  await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
  return {
    order,
    customer: { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer,
    baker: { id: owner.id, bakeryId: b.value.id, roles: ["customer", "baker"] } as Viewer,
  };
}

beforeEach(async () => {
  await resetDatabase();
  memoryGateway.clear();
  await clearNotices();
});

describe("openInvoice", () => {
  it("asks the gateway for the deposit from the quote, until the deposit window ends", async () => {
    const s = await setup();
    const r = await openInvoice(s.customer, s.order.code, "deposit", NOW);
    if (!r.ok) throw new Error(r.error);
    expect(r.value).toMatchObject({ purpose: "deposit", amount: 40000, status: "open", expiresAt: DUE, qrText: expect.stringMatching(/^memory:/) });
    const row = await db.invoice.findUniqueOrThrow({ where: { id: r.value.id } });
    expect(row).toMatchObject({ orderId: s.order.id, amount: 40000, expiresAt: DUE });
    // The gateway gets our invoice id as the reference and in the callback URL.
    const check = await memoryGateway.checkInvoice(row.qpayInvoiceId);
    expect(check.ok).toBe(true);
    expect((await notices())).toEqual([]);
  });

  it("gives back the same open invoice on a second click, and on many at once", async () => {
    const s = await setup();
    const first = await openInvoice(s.customer, s.order.code, "deposit", NOW);
    const again = await openInvoice(s.customer, s.order.code, "deposit", NOW);
    expect(again.ok && first.ok && again.value.id).toBe(first.ok && first.value.id);

    const other = await setup();
    const many = await Promise.all([1, 2, 3, 4].map(() => openInvoice(other.customer, other.order.code, "deposit", NOW)));
    expect(new Set(many.map((r) => r.ok && r.value.id)).size).toBe(1);
    expect(await db.invoice.count({ where: { orderId: other.order.id } })).toBe(1);
  });

  it("is NOT_FOUND for the тогооч and strangers", async () => {
    const s = await setup();
    const { user: stranger } = await createUser();
    for (const v of [s.baker, { id: stranger.id, bakeryId: null, roles: ["customer"] } as Viewer]) {
      expect(await openInvoice(v, s.order.code, "deposit", NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    }
    expect(await openInvoice(s.customer, "NOPE-NOPE", "deposit", NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await db.invoice.count()).toBe(0);
  });

  it("only bills what the order is waiting for", async () => {
    const quoted = await setup("quoted");
    expect(await openInvoice(quoted.customer, quoted.order.code, "deposit", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    const waiting = await setup();
    expect(await openInvoice(waiting.customer, waiting.order.code, "balance", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    // The deposit window has ended: the order expires on this look and there is nothing to pay.
    expect(await openInvoice(waiting.customer, waiting.order.code, "deposit", DUE)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    expect((await db.order.findUniqueOrThrow({ where: { id: waiting.order.id } })).status).toBe("expired");
  });

  it("bills the balance once the тогооч marks it ready, until the end of the event day", async () => {
    const s = await setup("awaiting_balance");
    const r = await openInvoice(s.customer, s.order.code, "balance", NOW);
    expect(r).toEqual({
      ok: true,
      value: expect.objectContaining({ purpose: "balance", amount: 40000, expiresAt: new Date("2026-11-28T16:00:00Z") }), // 00:00 on the 29th in UB
    });
  });

  it("opens a new invoice when the old one has run out", async () => {
    const s = await setup();
    const first = await openInvoice(s.customer, s.order.code, "deposit", NOW);
    if (!first.ok) throw new Error(first.error);
    await db.invoice.update({ where: { id: first.value.id }, data: { expiresAt: NOW } });
    const second = await openInvoice(s.customer, s.order.code, "deposit", NOW);
    expect(second.ok && second.value.id).not.toBe(first.value.id);
    expect((await db.invoice.findUniqueOrThrow({ where: { id: first.value.id } })).status).toBe("expired");
  });

  it("reports a gateway that is down, and saves nothing", async () => {
    const s = await setup();
    memoryGateway.failNext("createInvoice");
    expect(await openInvoice(s.customer, s.order.code, "deposit", NOW)).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    expect(await db.invoice.count()).toBe(0);
  });

  it("limits how often a customer can ask for new invoices", async () => {
    const s = await setup();
    for (let i = 0; i < INVOICE_LIMITS.perWindow; i++) {
      memoryGateway.failNext("createInvoice");
      await openInvoice(s.customer, s.order.code, "deposit", NOW);
    }
    expect(await openInvoice(s.customer, s.order.code, "deposit", NOW)).toEqual({ ok: false, error: "RATE_LIMITED" });
  });
});

describe("currentInvoice", () => {
  it("shows the open invoice to the customer only while it is valid", async () => {
    const s = await setup();
    expect(await currentInvoice(s.order.id, "deposit", NOW)).toBeNull();
    const r = await openInvoice(s.customer, s.order.code, "deposit", NOW);
    if (!r.ok) throw new Error(r.error);
    expect(await currentInvoice(s.order.id, "deposit", NOW)).toMatchObject({ id: r.value.id, links: [] });
    expect(await currentInvoice(s.order.id, "deposit", DUE)).toBeNull();
    expect(await currentInvoice(s.order.id, "balance", NOW)).toBeNull();
  });
});

describe("openInvoice edge cases", () => {
  it("has nothing to bill without a quote, with no balance left, or after the event day", async () => {
    const noQuote = await setup();
    await db.order.update({ where: { id: noQuote.order.id }, data: { currentQuoteId: null } });
    expect(await openInvoice(noQuote.customer, noQuote.order.code, "deposit", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });

    const full = await setup("awaiting_balance");
    await db.quote.updateMany({ where: { orderId: full.order.id }, data: { deposit: 80000, depositPercent: 100 } });
    expect(await openInvoice(full.customer, full.order.code, "balance", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });

    const late = await setup("awaiting_balance");
    expect(await openInvoice(late.customer, late.order.code, "balance", new Date("2026-11-28T16:00:00Z"))).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });

  it("puts the callback secret in the callback URL when one is configured", async () => {
    const env = await import("@/lib/env");
    const real = env.env();
    const spy = (await import("vitest")).vi.spyOn(env, "env").mockReturnValue({ ...real, QPAY_CALLBACK_SECRET: "s".repeat(32) });
    const calls: string[] = [];
    const gateway = { ...memoryGateway, createInvoice: async (i: { callbackUrl: string }) => (calls.push(i.callbackUrl), memoryGateway.createInvoice(i as never)) };
    const s = await setup();
    await openInvoice(s.customer, s.order.code, "deposit", NOW, gateway as never);
    expect(calls[0]).toMatch(/\/api\/payments\/qpay\/callback\?invoice=[0-9a-f-]+&token=s{32}$/);
    spy.mockRestore();
  });
});
