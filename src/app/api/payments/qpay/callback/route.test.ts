import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { db } = await import("@/lib/db");
const { resetDatabase } = await import("../../../../../../test/db");
const { createUser } = await import("../../../../../../test/factories");
const { openBakery } = await import("@/modules/identity/bakery");
const { memoryGateway } = await import("@/modules/payments/gateway");
const { openInvoice } = await import("@/modules/payments/invoices");
const { GET, POST } = await import("./route");

async function setup() {
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: "Callback", slug: "cb-shop", phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  const { user: customer } = await createUser();
  const order = await db.order.create({
    data: {
      code: "CBKP-2345",
      bakeryId: b.value.id,
      customerId: customer.id,
      kind: "custom",
      status: "awaiting_deposit",
      eventDate: new Date(Date.now() + 10 * 86_400_000),
      fulfillment: "pickup",
      depositDueAt: new Date(Date.now() + 86_400_000),
    },
  });
  const quote = await db.quote.create({ data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: 50, deposit: 40000 } });
  await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
  const inv = await openInvoice({ id: customer.id, bakeryId: null, roles: ["customer"] }, order.code, "deposit");
  if (!inv.ok) throw new Error(inv.error);
  return { order, invoice: await db.invoice.findUniqueOrThrow({ where: { id: inv.value.id } }) };
}

const call = (fn: typeof GET, query: string) => fn(new Request(`http://test/api/payments/qpay/callback?${query}`, { method: fn === GET ? "GET" : "POST", body: fn === GET ? undefined : '{"payment_status":"PAID"}' }));

describe("QPay callback route", () => {
  beforeEach(async () => {
    await resetDatabase();
    memoryGateway.clear();
  });

  it("ignores what the request says and asks the gateway", async () => {
    const s = await setup();
    // A forged "paid" callback for an unpaid invoice changes nothing.
    const forged = await call(POST, `invoice=${s.invoice.id}`);
    expect(forged.status).toBe(200);
    expect(await forged.text()).toBe("NOT_PAID");
    expect((await db.order.findUniqueOrThrow({ where: { id: s.order.id } })).status).toBe("awaiting_deposit");

    memoryGateway.markPaid(s.invoice.qpayInvoiceId);
    const paid = await call(GET, `invoice=${s.invoice.id}`);
    expect(paid.status).toBe(200);
    expect(await paid.text()).toBe("SUCCESS");
    expect(paid.headers.get("cache-control")).toBe("no-store");
    expect((await db.order.findUniqueOrThrow({ where: { id: s.order.id } })).status).toBe("in_progress");
    expect((await call(GET, `invoice=${s.invoice.id}`)).status).toBe(200); // a repeat is fine
  });

  it("answers 404 for unknown invoices and 503 when the gateway is down", async () => {
    const s = await setup();
    expect((await call(GET, "invoice=nope")).status).toBe(404);
    expect((await call(GET, "")).status).toBe(404);
    memoryGateway.failNext("checkInvoice");
    expect((await call(GET, `invoice=${s.invoice.id}`)).status).toBe(503);
  });
});
