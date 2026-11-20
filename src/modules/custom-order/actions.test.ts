import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { form, redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { createCustomOrderAction } = await import("./actions");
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
