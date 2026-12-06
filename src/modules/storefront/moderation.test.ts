import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { forgetHidden, hiddenKeys, isImageHidden, listBakeryImages, setImageHidden } from "./moderation";

async function bakeryWithImages(slug: string) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  const id = r.value.id;
  const k = (n: string) => `${slug}-${n}`.padEnd(22, "x").slice(0, 22) + ".webp";
  await db.storefrontProfile.create({ data: { bakeryId: id, logoKey: k("logo"), coverKey: k("cover") } });
  await db.portfolioItem.create({ data: { bakeryId: id, imageKey: k("pf"), caption: "Хурим", eventType: "wedding" } });
  await db.product.create({ data: { bakeryId: id, name: "Капкейк", price: 1000, imageKeys: [k("p1"), k("p2")] } });
  return { id, k };
}

describe("image moderation", () => {
  beforeEach(resetDatabase);

  it("lists every public image of a bakery with its kind", async () => {
    const { id, k } = await bakeryWithImages("aaa");
    expect(await listBakeryImages(id)).toEqual([
      { key: k("logo"), kind: "logo", label: "Лого", hidden: false },
      { key: k("cover"), kind: "cover", label: "Нүүр зураг", hidden: false },
      { key: k("pf"), kind: "portfolio", label: "Хурим", hidden: false },
      { key: k("p1"), kind: "product", label: "Капкейк", hidden: false },
      { key: k("p2"), kind: "product", label: "Капкейк", hidden: false },
    ]);
  });

  it("hides and shows again, idempotently", async () => {
    const { id, k } = await bakeryWithImages("aaa");
    expect(await setImageHidden(id, k("pf"), true)).toEqual({ ok: true, value: { changed: true } });
    expect(await setImageHidden(id, k("pf"), true)).toEqual({ ok: true, value: { changed: false } });
    expect(await isImageHidden(k("pf"))).toBe(true);
    expect([...(await hiddenKeys(id))]).toEqual([k("pf")]);
    expect((await listBakeryImages(id)).find((i) => i.key === k("pf"))?.hidden).toBe(true);

    expect(await setImageHidden(id, k("pf"), false)).toEqual({ ok: true, value: { changed: true } });
    expect(await isImageHidden(k("pf"))).toBe(false);
  });

  it("only touches the bakery's own images", async () => {
    const a = await bakeryWithImages("aaa");
    const b = await bakeryWithImages("bbb");
    expect(await setImageHidden(a.id, b.k("logo"), true)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await setImageHidden(a.id, "nonexistent.webp", true)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await isImageHidden(b.k("logo"))).toBe(false);
  });

  it("forgets hide markers for deleted images", async () => {
    const { id, k } = await bakeryWithImages("aaa");
    await setImageHidden(id, k("p1"), true);
    await forgetHidden([k("p1"), "other.webp"]);
    await forgetHidden([]);
    expect(await isImageHidden(k("p1"))).toBe(false);
  });
});
