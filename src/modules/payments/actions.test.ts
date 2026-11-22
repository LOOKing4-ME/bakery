import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { form, redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { openInvoiceAction } = await import("./actions");
const { memoryGateway } = await import("./gateway");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");
const { openBakery } = await import("../identity/bakery");

async function signIn(userId: string) {
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

describe("openInvoiceAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    memoryGateway.clear();
    resetNext({ "x-pathname": "/orders/PACT-2222" });
  });

  async function setup() {
    const { user: owner } = await createUser();
    const b = await openBakery(owner.id, { name: "Төлбөр", slug: "act-pay", phone: "99112233" });
    if (!b.ok) throw new Error(b.error);
    const { user: customer } = await createUser();
    const order = await db.order.create({
      data: {
        code: "PACT-2222",
        bakeryId: b.value.id,
        customerId: customer.id,
        kind: "custom",
        status: "awaiting_deposit",
        depositDueAt: new Date(Date.now() + 86_400_000),
        eventDate: new Date(Date.now() + 10 * 86_400_000),
        fulfillment: "pickup",
      },
    });
    const quote = await db.quote.create({ data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: 50, deposit: 40000 } });
    await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
    return { owner, customer };
  }

  it("sends anonymous visitors to log in", async () => {
    await setup();
    expect(await redirectOf(() => openInvoiceAction({}, form({ code: "PACT-2222", purpose: "deposit" })))).toMatch(/^\/login/);
  });

  it("opens the deposit invoice for the customer and explains refusals", async () => {
    const s = await setup();
    await signIn(s.customer.id);
    // A forged amount field is ignored: the amount is the quote's.
    expect(await openInvoiceAction({}, form({ code: "PACT-2222", purpose: "deposit", amount: "1" }))).toEqual({});
    expect(await db.invoice.findFirstOrThrow()).toMatchObject({ amount: 40000, purpose: "deposit" });

    expect((await openInvoiceAction({}, form({ code: "PACT-2222", purpose: "balance" }))).error).toContain("төлбөр хүлээгээгүй");
  });

  it("says the order is not found to the тогооч, and when QPay is down", async () => {
    const s = await setup();
    await signIn(s.owner.id);
    expect((await openInvoiceAction({}, form({ code: "PACT-2222", purpose: "deposit" }))).error).toBe("Захиалга олдсонгүй.");
    await signIn(s.customer.id);
    memoryGateway.failNext("createInvoice");
    expect((await openInvoiceAction({}, form({ code: "PACT-2222", purpose: "deposit" }))).error).toContain("QPay-тэй холбогдож");
  });
});

describe("checkPaymentAction and simulatePaymentAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    memoryGateway.clear();
    resetNext({ "x-pathname": "/orders/PACT-2222" });
  });

  it("explains an unpaid invoice, then records the simulated payment", async () => {
    const { checkPaymentAction, simulatePaymentAction } = await import("./actions");
    const { user: owner } = await createUser();
    const b = await openBakery(owner.id, { name: "Төлбөр", slug: "act-pay2", phone: "99112233" });
    if (!b.ok) throw new Error(b.error);
    const { user: customer } = await createUser();
    const order = await db.order.create({
      data: {
        code: "PACT-2222",
        bakeryId: b.value.id,
        customerId: customer.id,
        kind: "custom",
        status: "awaiting_deposit",
        depositDueAt: new Date(Date.now() + 86_400_000),
        eventDate: new Date(Date.now() + 10 * 86_400_000),
        fulfillment: "pickup",
      },
    });
    const quote = await db.quote.create({ data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: 50, deposit: 40000 } });
    await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
    await signIn(customer.id);
    const f = () => form({ code: "PACT-2222", purpose: "deposit" });

    expect((await checkPaymentAction({}, f())).error).toContain("нэхэмжлэх алга");
    await openInvoiceAction({}, f());
    expect((await checkPaymentAction({}, f())).error).toContain("хараахан орж ирээгүй");
    expect(await simulatePaymentAction({}, f())).toEqual({});
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("in_progress");
    expect((await simulatePaymentAction({}, f())).error).toContain("нэхэмжлэх алга");
  });
});

describe("markReadyAction and handOverAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/dashboard/orders/PACT-2222" });
  });

  it("let the тогооч move a paid order on, and explain refusals", async () => {
    const { markReadyAction, handOverAction } = await import("./actions");
    const { user: owner } = await createUser();
    const b = await openBakery(owner.id, { name: "Бэлэн", slug: "act-ready", phone: "99112233" });
    if (!b.ok) throw new Error(b.error);
    const { user: customer } = await createUser();
    const order = await db.order.create({
      data: { code: "PACT-2222", bakeryId: b.value.id, customerId: customer.id, kind: "custom", status: "in_progress", eventDate: new Date(Date.now() + 5 * 86_400_000), fulfillment: "pickup" },
    });
    const quote = await db.quote.create({ data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: 100, deposit: 80000 } });
    await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
    await signIn(owner.id);
    const f = () => form({ code: "PACT-2222" });

    expect((await handOverAction({}, f())).error).toContain("боломжгүй");
    expect(await markReadyAction({}, f())).toEqual({});
    expect(await handOverAction({}, f())).toEqual({});
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("handed_over");
    expect((await markReadyAction({}, f())).error).toContain("боломжгүй");
  });
});

describe("bakerCancelAction and cancelPaidAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    memoryGateway.clear();
    resetNext({ "x-pathname": "/orders/PACT-2222" });
  });

  async function paid(slug: string) {
    const { user: owner } = await createUser();
    const b = await openBakery(owner.id, { name: "Цуцлах", slug, phone: "99112233" });
    if (!b.ok) throw new Error(b.error);
    const { user: customer } = await createUser();
    const order = await db.order.create({
      data: { code: "PACT-2222", bakeryId: b.value.id, customerId: customer.id, kind: "custom", status: "in_progress", eventDate: new Date(Date.now() + 5 * 86_400_000), fulfillment: "pickup" },
    });
    const quote = await db.quote.create({ data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: 50, deposit: 40000 } });
    await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
    return { owner, customer, order };
  }

  it("the тогооч needs a reason", async () => {
    const { bakerCancelAction } = await import("./actions");
    const s = await paid("act-bc");
    await signIn(s.owner.id);
    expect((await bakerCancelAction({}, form({ code: "PACT-2222", reason: "x" }))).error).toContain("шалтгаан");
    expect(await bakerCancelAction({}, form({ code: "PACT-2222", reason: "Тоног төхөөрөмж эвдэрсэн" }))).toEqual({});
    expect((await db.order.findUniqueOrThrow({ where: { id: s.order.id } })).status).toBe("cancelled");
  });

  it("the customer cancels while it is being made", async () => {
    const { cancelPaidAction } = await import("./actions");
    const s = await paid("act-cp");
    await signIn(s.customer.id);
    expect(await cancelPaidAction({}, form({ code: "PACT-2222" }))).toEqual({});
    expect((await cancelPaidAction({}, form({ code: "PACT-2222" }))).error).toContain("боломжгүй");
  });
});
