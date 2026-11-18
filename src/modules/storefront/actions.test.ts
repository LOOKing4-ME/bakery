import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { form, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const actions = await import("./actions");
const { pricingAction } = actions;
const { getStorefrontProfile } = await import("./profile");
const { listPortfolio } = await import("./portfolio");
const { listProducts } = await import("./products");
const { getFulfillment } = await import("./fulfillment");
const sharp = (await import("sharp")).default;
const { getPricingConfig } = await import("./pricing");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");
const { openBakery } = await import("../identity/bakery");

async function signedInBaker() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: "act-shop", phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  const { token, expiresAt } = await createSession(user.id);
  await setSessionCookie(token, expiresAt);
  return r.value.id;
}

describe("pricingAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext();
  });

  it("dispatches by op and reports errors in Mongolian", async () => {
    const bakeryId = await signedInBaker();
    expect(await pricingAction({}, form({ op: "addSize", name: "2 кг", servings: "", price: "80000" }))).toMatchObject({
      saved: true,
    });
    expect((await getPricingConfig(bakeryId)).sizes[0]).toMatchObject({ name: "2 кг", basePrice: 80000 });

    expect(await pricingAction({}, form({ op: "addGroup", name: "Чимэглэл", multi: "on" }))).toMatchObject({ saved: true });
    expect((await getPricingConfig(bakeryId)).groups[0].multi).toBe(true);

    expect((await pricingAction({}, form({ op: "addSize", name: "x", price: "-1" }))).error).toContain("Утгаа шалгана");
    expect((await pricingAction({}, form({ op: "deleteSize", id: "missing" }))).error).toContain("олдсонгүй");
  });

  it("refuses unknown ops, including prototype names", async () => {
    await signedInBaker();
    for (const op of ["drop", "toString", "constructor", "__proto__", ""]) {
      expect((await pricingAction({}, form({ op }))).error).toContain("Утгаа шалгана");
    }
  });
});

const png = () => sharp({ create: { width: 32, height: 32, channels: 3, background: "#d4a373" } }).png().toBuffer();
const withFiles = (fields: Record<string, string>, files: { name: string; bytes: Buffer }[], field = "image") => {
  const f = form(fields);
  for (const file of files) f.append(field, new File([new Uint8Array(file.bytes)], file.name, { type: "image/png" }));
  return f;
};

describe("storefront settings actions", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext();
  });

  it("saves the introduction and reports bad input", async () => {
    const id = await signedInBaker();
    const ok = await actions.saveIntroAction(
      {},
      (() => {
        const f = form({ about: "Гар хийц", hours: "10-19", district: "khan_uul" });
        f.append("eventTypes", "wedding");
        f.append("eventTypes", "kids");
        return f;
      })(),
    );
    expect(ok.saved).toBe(true);
    expect(await getStorefrontProfile(id)).toMatchObject({ about: "Гар хийц", district: "khan_uul", eventTypes: ["wedding", "kids"] });
    expect((await actions.saveIntroAction({}, form({ about: "x".repeat(2001), hours: "", district: "" }))).error).toContain("2000");
  });

  it("uploads and removes a logo, and refuses non-images", async () => {
    const id = await signedInBaker();
    expect((await actions.uploadBrandImageAction({}, withFiles({ kind: "logo" }, [{ name: "l.png", bytes: await png() }]))).saved).toBe(true);
    expect((await getStorefrontProfile(id)).logoKey).not.toBeNull();
    expect((await actions.uploadBrandImageAction({}, withFiles({ kind: "cover" }, [{ name: "c.png", bytes: Buffer.from("x") }]))).error).toContain("JPG");
    expect((await actions.uploadBrandImageAction({}, form({ kind: "cover" }))).error).toContain("Зураг сонгоно");
    await actions.removeBrandImageAction(form({ kind: "logo" }));
    expect((await getStorefrontProfile(id)).logoKey).toBeNull();
  });

  it("adds, edits and deletes portfolio photos", async () => {
    const id = await signedInBaker();
    const added = await actions.addPortfolioAction({}, withFiles({ eventType: "wedding", caption: "Хурим" }, [{ name: "p.png", bytes: await png() }]));
    expect(added.saved).toBe(true);
    const [item] = await listPortfolio(id);
    expect((await actions.updatePortfolioAction({}, form({ id: item.id, eventType: "kids", caption: "Хүүхэд" }))).saved).toBe(true);
    expect((await listPortfolio(id))[0].eventType).toBe("kids");
    expect((await actions.updatePortfolioAction({}, form({ id: "missing", eventType: "kids" }))).error).toContain("олдсонгүй");
    expect((await actions.addPortfolioAction({}, withFiles({ eventType: "" }, [{ name: "p.png", bytes: await png() }]))).error).toContain("Арга хэмжээ");
    await actions.deletePortfolioAction(form({ id: item.id }));
    expect(await listPortfolio(id)).toEqual([]);
  });

  it("manages products, including switching availability off", async () => {
    const id = await signedInBaker();
    const fields = { name: "Капкейк", description: "", price: "24000", leadDays: "1", available: "on" };
    expect((await actions.addProductAction({}, withFiles(fields, [{ name: "a.png", bytes: await png() }], "images"))).saved).toBe(true);
    const [product] = await listProducts(id);
    expect(product.imageKeys).toHaveLength(1);

    // The checkbox is absent when unticked.
    const unticked = { name: fields.name, description: fields.description, price: fields.price, leadDays: fields.leadDays };
    expect((await actions.updateProductAction({}, form({ ...unticked, id: product.id }))).saved).toBe(true);
    expect((await listProducts(id))[0].available).toBe(false);

    expect((await actions.addProductImagesAction({}, withFiles({ id: product.id }, [{ name: "b.png", bytes: await png() }], "images"))).saved).toBe(true);
    expect((await actions.addProductImagesAction({}, form({ id: product.id }))).error).toContain("Зураг сонгоно");
    await actions.removeProductImageAction(form({ id: product.id, key: (await listProducts(id))[0].imageKeys[0] }));
    expect((await listProducts(id))[0].imageKeys).toHaveLength(1);

    expect((await actions.addProductAction({}, form({ ...fields, price: "0" }))).error).toContain("үнэ");
    await actions.deleteProductAction(form({ id: product.id }));
    expect(await listProducts(id)).toEqual([]);
  });

  it("saves fulfillment and echoes the submitted values on error", async () => {
    const id = await signedInBaker();
    const f = form({ pickupEnabled: "on", deliveryEnabled: "on", deliveryFee: "5000" });
    const refused = await actions.saveFulfillmentAction({}, f);
    expect(refused).toMatchObject({ error: expect.stringContaining("дүүргээ"), values: { deliveryEnabled: true, deliveryFee: "5000" } });

    f.append("deliveryDistricts", "khan_uul");
    expect((await actions.saveFulfillmentAction({}, f)).saved).toBe(true);
    expect((await getFulfillment(id)).delivery).toEqual({ enabled: true, fee: 5000, districts: ["khan_uul"] });
    expect((await actions.saveFulfillmentAction({}, form({}))).error).toContain("аль нэгийг");
  });

  it("refuses customers without a bakery", async () => {
    const { user } = await createUser();
    const { token, expiresAt } = await createSession(user.id);
    await setSessionCookie(token, expiresAt);
    await expect(actions.saveIntroAction({}, form({ about: "", hours: "", district: "" }))).rejects.toThrow("forbidden");
  });
});
