import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { imageStore } from "@/lib/images/store";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import {
  PRODUCT_LIMITS,
  addProduct,
  addProductImages,
  deleteProduct,
  getProduct,
  listProducts,
  removeProductImage,
  updateProduct,
} from "./products";

let png: Buffer;
const photo = async () => (png ??= await sharp({ create: { width: 40, height: 40, channels: 3, background: "#f4a261" } }).png().toBuffer());

async function bakeryId() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: `pr-${user.id.slice(-8)}`, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  return r.value.id;
}

const cupcake = { name: " Капкейк (6 ш) ", description: "Ваниль, шоколад", price: "24000", leadDays: "1" };

describe("products", () => {
  beforeEach(resetDatabase);

  it("adds a product with images and lists it in order", async () => {
    const id = await bakeryId();
    const r = await addProduct(id, cupcake, [await photo(), await photo()]);
    if (!r.ok) throw new Error(r.error);
    expect(r.value).toMatchObject({ name: "Капкейк (6 ш)", price: 24000, leadDays: 1, available: true });
    expect(r.value.imageKeys).toHaveLength(2);
    for (const k of r.value.imageKeys) expect(await imageStore().read(k)).not.toBeNull();

    await addProduct(id, { name: "Талх", price: 5000 });
    expect((await listProducts(id)).map((p) => p.name)).toEqual(["Капкейк (6 ш)", "Талх"]);
    expect(await getProduct(r.value.id)).toMatchObject({ bakeryId: id, price: 24000 });
    expect(await getProduct("missing")).toBeNull();
  });

  it("hides unavailable products from the public list", async () => {
    const id = await bakeryId();
    const r = await addProduct(id, cupcake);
    if (!r.ok) throw new Error(r.error);
    await addProduct(id, { name: "Талх", price: 5000 });
    expect((await updateProduct(id, r.value.id, { ...cupcake, available: "" })).ok).toBe(true);
    expect((await listProducts(id, { availableOnly: true })).map((p) => p.name)).toEqual(["Талх"]);
    expect(await listProducts(id)).toHaveLength(2);
  });

  it("manages up to four images and deletes files with the product", async () => {
    const id = await bakeryId();
    const r = await addProduct(id, cupcake, [await photo()]);
    if (!r.ok) throw new Error(r.error);
    expect((await addProductImages(id, r.value.id, [await photo(), await photo(), await photo()])).ok).toBe(true);
    expect(await addProductImages(id, r.value.id, [await photo()])).toEqual({ ok: false, error: "TOO_MANY_IMAGES" });

    const keys = (await getProduct(r.value.id))!.imageKeys;
    expect(keys).toHaveLength(PRODUCT_LIMITS.imagesPerProduct);
    expect((await removeProductImage(id, r.value.id, keys[0])).ok).toBe(true);
    expect(await imageStore().read(keys[0])).toBeNull();
    expect((await getProduct(r.value.id))!.imageKeys).toEqual(keys.slice(1));

    expect((await deleteProduct(id, r.value.id)).ok).toBe(true);
    for (const k of keys.slice(1)) expect(await imageStore().read(k)).toBeNull();
  });

  it("stores no images if any upload is bad", async () => {
    const id = await bakeryId();
    expect(await addProduct(id, cupcake, [await photo(), Buffer.from("nope")])).toEqual({ ok: false, error: "NOT_AN_IMAGE" });
    expect(await db.product.count()).toBe(0);
    expect(await addProduct(id, cupcake, Array(5).fill(await photo()))).toEqual({ ok: false, error: "TOO_MANY_IMAGES" });
  });

  it(`stops at ${PRODUCT_LIMITS.products} products`, async () => {
    const id = await bakeryId();
    await db.product.createMany({
      data: Array.from({ length: PRODUCT_LIMITS.products }, (_, i) => ({ bakeryId: id, name: `P${i}`, price: 1000 })),
    });
    expect(await addProduct(id, cupcake)).toEqual({ ok: false, error: "LIMIT_REACHED" });
  });

  it.each([
    ["empty name", { ...cupcake, name: " " }],
    ["zero price", { ...cupcake, price: "0" }],
    ["fractional price", { ...cupcake, price: "99.5" }],
    ["lead time over 60", { ...cupcake, leadDays: "61" }],
    ["long description", { ...cupcake, description: "x".repeat(1001) }],
  ])("rejects %s", async (_label, input) => {
    const id = await bakeryId();
    expect(await addProduct(id, input)).toEqual({ ok: false, error: "INVALID_INPUT" });
  });

  it("cannot change another bakery's products", async () => {
    const mine = await bakeryId();
    const theirs = await bakeryId();
    const r = await addProduct(theirs, cupcake, [await photo()]);
    if (!r.ok) throw new Error(r.error);
    const key = r.value.imageKeys[0];
    expect(await updateProduct(mine, r.value.id, { ...cupcake, price: 1 })).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await addProductImages(mine, r.value.id, [await photo()])).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await removeProductImage(mine, r.value.id, key)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await deleteProduct(mine, r.value.id)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect((await getProduct(r.value.id))!.price).toBe(24000);
    await deleteProduct(theirs, r.value.id);
  });
});
