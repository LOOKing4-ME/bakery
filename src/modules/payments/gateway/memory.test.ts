import { beforeEach, describe, expect, it } from "vitest";
import { MemoryGateway } from "./memory";

const NOW = new Date("2026-11-22T10:00:00Z");
const input = { ref: "K7Q2-M9XD-deposit", amount: 40000, description: "Урьдчилгаа K7Q2-M9XD", callbackUrl: "http://x/cb", expiresAt: NOW };

let g: MemoryGateway;
beforeEach(() => {
  g = new MemoryGateway();
});

describe("MemoryGateway", () => {
  it("creates invoices that stay unpaid until someone pays them", async () => {
    const inv = await g.createInvoice(input);
    if (!inv.ok) throw new Error(inv.error);
    expect(inv.value).toMatchObject({ invoiceId: expect.any(String), qrText: expect.stringContaining(inv.value.invoiceId) });
    expect(await g.checkInvoice(inv.value.invoiceId)).toEqual({ ok: true, value: { payments: [] } });

    g.markPaid(inv.value.invoiceId, NOW);
    const paid = await g.checkInvoice(inv.value.invoiceId);
    expect(paid).toEqual({ ok: true, value: { payments: [{ paymentId: expect.any(String), amount: 40000, paidAt: NOW }] } });
    // Paying is idempotent per call: the same payment comes back on every check.
    expect(await g.checkInvoice(inv.value.invoiceId)).toEqual(paid);
  });

  it("can pay a different amount, to test mismatches, and knows nothing of other invoices", async () => {
    const inv = await g.createInvoice(input);
    if (!inv.ok) throw new Error(inv.error);
    g.markPaid(inv.value.invoiceId, NOW, 100);
    const r = await g.checkInvoice(inv.value.invoiceId);
    expect(r.ok && r.value.payments[0].amount).toBe(100);
    expect(await g.checkInvoice("nope")).toEqual({ ok: false, error: "GATEWAY_REJECTED" });
    expect(() => g.markPaid("nope", NOW)).toThrow();
  });

  it("records refunds and cancellations, and can be told to fail", async () => {
    const inv = await g.createInvoice(input);
    if (!inv.ok) throw new Error(inv.error);
    const pay = g.markPaid(inv.value.invoiceId, NOW);
    expect(await g.refund(pay.paymentId)).toEqual({ ok: true, value: undefined });
    expect(g.refunded).toEqual([pay.paymentId]);
    expect(await g.refund("unknown")).toEqual({ ok: false, error: "GATEWAY_REJECTED" });

    g.failNext("refund");
    expect(await g.refund(pay.paymentId)).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    g.failNext("createInvoice");
    expect(await g.createInvoice(input)).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    expect((await g.createInvoice(input)).ok).toBe(true); // only the next call fails
    g.failNext("checkInvoice");
    expect(await g.checkInvoice(inv.value.invoiceId)).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    g.failNext("cancelInvoice");
    expect(await g.cancelInvoice(inv.value.invoiceId)).toEqual({ ok: false, error: "GATEWAY_UNAVAILABLE" });
    expect(await g.cancelInvoice("nope")).toEqual({ ok: false, error: "GATEWAY_REJECTED" });

    expect(await g.cancelInvoice(inv.value.invoiceId)).toEqual({ ok: true, value: undefined });
    g.clear();
    expect(await g.checkInvoice(inv.value.invoiceId)).toEqual({ ok: false, error: "GATEWAY_REJECTED" });
  });
});
