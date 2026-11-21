import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { form, redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { acceptQuoteAction, cancelOrderAction, createCustomOrderAction, createProductOrderAction } = await import("./actions");
const { addProduct } = await import("../storefront/products");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");
const { openBakery } = await import("../identity/bakery");
const { addSize, setMinLeadDays } = await import("../storefront/pricing-admin");
const { getPricingConfig } = await import("../storefront/pricing");
const { saveFulfillment } = await import("../storefront/fulfillment");
const { earliestDate } = await import("./rules");

async function signIn(userId: string) {
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

async function shop() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: "act-order", phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  await db.bakery.update({ where: { id: r.value.id }, data: { status: "approved", address: "БЗД" } });
  await addSize(r.value.id, { name: "20 см", servings: "", basePrice: "80000" });
  await setMinLeadDays(r.value.id, 1);
  await saveFulfillment(r.value.id, { pickupEnabled: true, deliveryEnabled: false, deliveryFee: 0, deliveryDistricts: [] });
  return (await getPricingConfig(r.value.id)).sizes[0].id;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

describe("createCustomOrderAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/b/act-order/order?size=abc" });
  });

  it("sends anonymous visitors to log in and back to the form", async () => {
    expect(await redirectOf(() => createCustomOrderAction({}, form({ slug: "act-order" })))).toBe(
      `/login?next=${encodeURIComponent("/b/act-order/order?size=abc")}`,
    );
  });

  it("creates the order and opens its page", async () => {
    const sizeId = await shop();
    const { user } = await createUser();
    await signIn(user.id);
    const f = form({ slug: "act-order", sizeId, eventDate: ymd(earliestDate(new Date(), 1)), fulfillment: "pickup", eventType: "" });
    f.append("optionIds", ""); // a single-choice group left at "none"
    f.append("images", new File([], "empty.png")); // an empty file input
    const url = await redirectOf(() => createCustomOrderAction({}, f));
    const order = await db.order.findFirstOrThrow();
    expect(url).toBe(`/orders/${order.code}`);
    expect(order).toMatchObject({ customerId: user.id, status: "requested", referenceKeys: [] });
  });

  it("explains refusals in Mongolian and echoes what was typed", async () => {
    const sizeId = await shop();
    const { user } = await createUser();
    await signIn(user.id);
    const values = { slug: "act-order", sizeId, eventDate: ymd(new Date()), fulfillment: "pickup", note: "Ягаан" };
    const state = await createCustomOrderAction({}, form(values));
    expect(state.error).toContain("амжихгүй");
    expect(state.values).toMatchObject({ sizeId, note: "Ягаан", optionIds: [] });

    const many = form({ ...values, eventDate: ymd(earliestDate(new Date(), 1)) });
    for (let i = 0; i < 6; i++) many.append("images", new File([new Uint8Array([1])], `${i}.png`));
    expect((await createCustomOrderAction({}, many)).error).toContain("5-аас ихгүй");
    expect(await db.order.count()).toBe(0);
  });
});

describe("accept and cancel actions", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/orders/ACPT-2222" });
  });

  async function quotedOrder() {
    const { user: owner } = await createUser();
    const b = await openBakery(owner.id, { name: "Сайхан", slug: "act-accept", phone: "99112233" });
    if (!b.ok) throw new Error(b.error);
    const { user: customer } = await createUser();
    const order = await db.order.create({
      data: {
        code: "ACPT-2222",
        bakeryId: b.value.id,
        customerId: customer.id,
        kind: "custom",
        status: "quoted",
        eventDate: new Date(Date.now() + 10 * 86_400_000),
        fulfillment: "pickup",
      },
    });
    const quote = await db.quote.create({
      data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: 50, deposit: 40000 },
    });
    await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
    return { customer, quoteId: quote.id };
  }

  it("sends anonymous visitors to log in", async () => {
    const { quoteId } = await quotedOrder();
    expect(await redirectOf(() => acceptQuoteAction({}, form({ code: "ACPT-2222", quoteId })))).toMatch(/^\/login/);
    expect(await redirectOf(() => cancelOrderAction({}, form({ code: "ACPT-2222" })))).toMatch(/^\/login/);
  });

  it("answers other people as not found and accepts for the customer", async () => {
    const { customer, quoteId } = await quotedOrder();
    const { user: stranger } = await createUser();
    await signIn(stranger.id);
    expect(await acceptQuoteAction({}, form({ code: "ACPT-2222", quoteId }))).toMatchObject({ error: "Захиалга олдсонгүй." });

    resetNext();
    await signIn(customer.id);
    expect(await acceptQuoteAction({}, form({ code: "ACPT-2222", quoteId: "stale" }))).toMatchObject({
      error: "Үнийн санал шинэчлэгдсэн, дахин харна уу.",
    });
    expect(await acceptQuoteAction({}, form({ code: "ACPT-2222", quoteId }))).toEqual({});
    expect(await cancelOrderAction({}, form({ code: "ACPT-2222" }))).toEqual({});
    expect((await db.order.findUniqueOrThrow({ where: { code: "ACPT-2222" } })).status).toBe("cancelled");
  });
});

describe("createProductOrderAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/b/act-order/order/products" });
  });

  it("orders the products with a quantity above zero and opens the order", async () => {
    await shop();
    const bakery = await db.bakery.findUniqueOrThrow({ where: { slug: "act-order" } });
    const a = await addProduct(bakery.id, { name: "Эклер", price: 4000 });
    const b = await addProduct(bakery.id, { name: "Бялуу", price: 35000 });
    if (!a.ok || !b.ok) throw new Error("product");
    const { user } = await createUser();
    await signIn(user.id);
    const f = form({ slug: "act-order", eventDate: ymd(earliestDate(new Date(), 0)), fulfillment: "pickup", eventType: "" });
    f.append(`qty.${a.value.id}`, "3");
    f.append(`qty.${b.value.id}`, "0");
    const url = await redirectOf(() => createProductOrderAction({}, f));
    const order = await db.order.findFirstOrThrow({ include: { items: true } });
    expect(url).toBe(`/orders/${order.code}`);
    expect(order.items).toMatchObject([{ name: "Эклер", qty: 3, unitPrice: 4000 }]);
  });

  it("keeps what was chosen and explains a refusal", async () => {
    await shop();
    const { user } = await createUser();
    await signIn(user.id);
    const f = form({ slug: "act-order", eventDate: ymd(earliestDate(new Date(), 0)), fulfillment: "pickup", note: "Савлана уу" });
    f.append("qty.someid", "0");
    const state = await createProductOrderAction({}, f);
    expect(state).toMatchObject({ error: "Дор хаяж нэг бүтээгдэхүүн сонгоно уу.", values: { qty: { someid: "0" }, note: "Савлана уу" } });
  });
});
