import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { getPricingConfig, quoteCustomCake } from "./pricing";

async function bakeryWithPricing(slug: string) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  const bakeryId = r.value.id;
  await db.storefrontProfile.create({ data: { bakeryId, minLeadDays: 3 } });
  const [small, large] = await Promise.all([
    db.cakeSize.create({ data: { bakeryId, name: "1 кг", servings: 8, basePrice: 45_000, position: 1 } }),
    db.cakeSize.create({ data: { bakeryId, name: "2 кг", servings: 16, basePrice: 80_000, position: 2 } }),
  ]);
  const flavour = await db.optionGroup.create({
    data: {
      bakeryId,
      name: "Амт",
      position: 1,
      options: { create: [{ name: "Ваниль", extraPrice: 0, position: 1 }, { name: "Шоколад", extraPrice: 5_000, position: 2 }] },
    },
    include: { options: true },
  });
  const decor = await db.optionGroup.create({
    data: {
      bakeryId,
      name: "Чимэглэл",
      multi: true,
      position: 2,
      options: { create: [{ name: "Цэцгэн чимэглэл", extraPrice: 15_000, position: 1 }] },
    },
    include: { options: true },
  });
  const opt = (name: string) => [...flavour.options, ...decor.options].find((o) => o.name === name)!.id;
  return { bakeryId, small, large, opt };
}

describe("quoteCustomCake", () => {
  beforeEach(resetDatabase);

  it("computes the spec example from the database: 80,000 + 5,000 + 15,000 = 100,000₮", async () => {
    const b = await bakeryWithPricing("shop-a");
    const r = await quoteCustomCake(b.bakeryId, { sizeId: b.large.id, optionIds: [b.opt("Шоколад"), b.opt("Цэцгэн чимэглэл")] });
    expect(r.ok && r.value).toMatchObject({ sizeName: "2 кг", total: 100_000, minLeadDays: 3 });
  });

  it("loads sizes and groups in display order", async () => {
    const b = await bakeryWithPricing("shop-a");
    const config = await getPricingConfig(b.bakeryId);
    expect(config.sizes.map((s) => s.name)).toEqual(["1 кг", "2 кг"]);
    expect(config.groups.map((g) => [g.name, g.options.map((o) => o.name)])).toEqual([
      ["Амт", ["Ваниль", "Шоколад"]],
      ["Чимэглэл", ["Цэцгэн чимэглэл"]],
    ]);
  });

  it("rejects a size or option belonging to another bakery", async () => {
    const a = await bakeryWithPricing("shop-a");
    const b = await bakeryWithPricing("shop-b");
    expect(await quoteCustomCake(a.bakeryId, { sizeId: b.large.id, optionIds: [] })).toEqual({
      ok: false,
      error: "UNKNOWN_SIZE",
    });
    expect(await quoteCustomCake(a.bakeryId, { sizeId: a.large.id, optionIds: [b.opt("Шоколад")] })).toEqual({
      ok: false,
      error: "UNKNOWN_OPTION",
    });
  });

  it("rejects malformed input", async () => {
    const b = await bakeryWithPricing("shop-a");
    for (const bad of [null, {}, { sizeId: 5, optionIds: [] }, { sizeId: "x", optionIds: "y" }]) {
      expect(await quoteCustomCake(b.bakeryId, bad)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
  });

  it("reports a bakery without sizes", async () => {
    const { user } = await createUser();
    const r = await openBakery(user.id, { name: "Хоосон", slug: "empty-shop", phone: "99112233" });
    if (!r.ok) throw new Error(r.error);
    expect(await quoteCustomCake(r.value.id, { sizeId: "x", optionIds: [] })).toEqual({ ok: false, error: "NO_PRICING" });
    expect((await getPricingConfig(r.value.id)).minLeadDays).toBe(1); // default
  });
});
