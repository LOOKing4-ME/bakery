import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { listBakeries } from "./discovery";
import { setImageHidden } from "./moderation";
import { listPortfolio, portfolioEventTypes } from "./portfolio";
import { listProducts } from "./products";
import { getPublicBakery } from "./public";

const key = (n: string) => `${n}`.padEnd(22, "x").slice(0, 22) + ".webp";

async function approvedBakery() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: "hidden-shop", phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  const id = r.value.id;
  await db.bakery.update({ where: { id }, data: { status: "approved" } });
  await db.storefrontProfile.create({ data: { bakeryId: id, logoKey: key("logo"), coverKey: key("cover") } });
  await db.portfolioItem.create({ data: { bakeryId: id, imageKey: key("wedding"), eventType: "wedding" } });
  await db.portfolioItem.create({ data: { bakeryId: id, imageKey: key("kids"), eventType: "kids" } });
  await db.product.create({ data: { bakeryId: id, name: "Капкейк", price: 1000, imageKeys: [key("p1"), key("p2")] } });
  return id;
}

describe("hidden images on public surfaces", () => {
  beforeEach(resetDatabase);

  it("disappear everywhere the public looks, and come back when shown", async () => {
    const id = await approvedBakery();
    for (const k of ["logo", "cover", "wedding", "p1"]) await setImageHidden(id, key(k), true);

    const page = await getPublicBakery("hidden-shop");
    expect(page?.storefront).toMatchObject({ logoKey: null, coverKey: null });
    expect((await listPortfolio(id, undefined, { visibleOnly: true })).map((p) => p.imageKey)).toEqual([key("kids")]);
    expect(await portfolioEventTypes(id)).toEqual(["kids"]);
    expect((await listProducts(id, { availableOnly: true }))[0].imageKeys).toEqual([key("p2")]);
    expect((await listBakeries()).items[0].logoKey).toBeNull();

    // The owner still sees everything in the dashboard lists.
    expect(await listPortfolio(id)).toHaveLength(2);
    expect((await listProducts(id))[0].imageKeys).toEqual([key("p1"), key("p2")]);

    await setImageHidden(id, key("logo"), false);
    expect((await getPublicBakery("hidden-shop"))?.storefront.logoKey).toBe(key("logo"));
    expect((await listBakeries()).items[0].logoKey).toBe(key("logo"));
  });
});

describe("owner deletes a hidden image", () => {
  beforeEach(resetDatabase);

  it("the hide marker goes with it", async () => {
    const { deletePortfolioItem } = await import("./portfolio");
    const { removeProductImage, deleteProduct } = await import("./products");
    const { removeBrandImage } = await import("./profile");
    const id = await approvedBakery();
    for (const k of ["logo", "wedding", "p1", "p2"]) await setImageHidden(id, key(k), true);

    const photo = await db.portfolioItem.findFirstOrThrow({ where: { imageKey: key("wedding") } });
    const product = await db.product.findFirstOrThrow();
    await deletePortfolioItem(id, photo.id);
    await removeProductImage(id, product.id, key("p1"));
    await deleteProduct(id, product.id);
    await removeBrandImage(id, "logo");
    expect(await db.hiddenImage.count()).toBe(0);
  });
});
