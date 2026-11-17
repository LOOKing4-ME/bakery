import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { getPricingConfig } from "./pricing";
import {
  PRICING_LIMITS,
  addGroup,
  addOption,
  addSize,
  deleteGroup,
  deleteOption,
  deleteSize,
  moveGroup,
  moveSize,
  setMinLeadDays,
  updateGroup,
  updateOption,
  updateSize,
} from "./pricing-admin";

async function bakeryId(slug = `shop-${Math.random().toString(36).slice(2, 8)}`) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  return r.value.id;
}

const sizeNames = async (id: string) => (await getPricingConfig(id)).sizes.map((s) => s.name);

describe("sizes", () => {
  beforeEach(resetDatabase);

  it("adds, edits, reorders and deletes", async () => {
    const id = await bakeryId();
    expect((await addSize(id, { name: " 1 кг ", servings: "8", basePrice: "45000" })).ok).toBe(true);
    await addSize(id, { name: "2 кг", servings: "", basePrice: 80000 });
    await addSize(id, { name: "3 кг", basePrice: 110000 });
    expect(await sizeNames(id)).toEqual(["1 кг", "2 кг", "3 кг"]);
    const [first, second] = (await getPricingConfig(id)).sizes;
    expect(first).toMatchObject({ name: "1 кг", servings: 8, basePrice: 45000 });
    expect(second.servings).toBeNull();

    await moveSize(id, second.id, "up");
    expect(await sizeNames(id)).toEqual(["2 кг", "1 кг", "3 кг"]);
    await moveSize(id, second.id, "up"); // already first: no change
    expect(await sizeNames(id)).toEqual(["2 кг", "1 кг", "3 кг"]);
    await moveSize(id, first.id, "down");
    expect(await sizeNames(id)).toEqual(["2 кг", "3 кг", "1 кг"]);

    expect((await updateSize(id, first.id, { name: "1.5 кг", servings: 12, basePrice: 60000 })).ok).toBe(true);
    expect((await deleteSize(id, second.id)).ok).toBe(true);
    expect(await sizeNames(id)).toEqual(["3 кг", "1.5 кг"]);
  });

  it(`allows at most ${PRICING_LIMITS.sizes}`, async () => {
    const id = await bakeryId();
    for (let i = 1; i <= PRICING_LIMITS.sizes; i++) await addSize(id, { name: `${i} кг`, basePrice: i * 1000 });
    expect(await addSize(id, { name: "extra", basePrice: 1 })).toEqual({ ok: false, error: "LIMIT_REACHED" });
  });

  it.each([
    ["empty name", { name: " ", basePrice: 1 }],
    ["negative price", { name: "x", basePrice: -1 }],
    ["fractional price", { name: "x", basePrice: 10.5 }],
    ["huge price", { name: "x", basePrice: PRICING_LIMITS.maxPrice + 1 }],
    ["zero servings", { name: "x", basePrice: 1, servings: 0 }],
    ["text price", { name: "x", basePrice: "abc" }],
  ])("rejects %s", async (_label, input) => {
    const id = await bakeryId();
    expect(await addSize(id, input)).toEqual({ ok: false, error: "INVALID_INPUT" });
  });

  it("cannot touch another bakery's sizes", async () => {
    const mine = await bakeryId();
    const theirs = await bakeryId();
    await addSize(theirs, { name: "1 кг", basePrice: 1000 });
    const theirSize = (await getPricingConfig(theirs)).sizes[0];
    expect(await updateSize(mine, theirSize.id, { name: "hack", basePrice: 1 })).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await deleteSize(mine, theirSize.id)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await moveSize(mine, theirSize.id, "up")).toEqual({ ok: false, error: "NOT_FOUND" });
    expect((await getPricingConfig(theirs)).sizes[0].name).toBe("1 кг");
  });
});

describe("option groups and options", () => {
  beforeEach(resetDatabase);

  it("builds groups with options, edits, reorders and cascades on delete", async () => {
    const id = await bakeryId();
    await addGroup(id, { name: "Амт" });
    await addGroup(id, { name: "Чимэглэл", multi: "on" });
    let [flavour, decor] = (await getPricingConfig(id)).groups;
    expect(flavour.multi).toBe(false);
    expect(decor.multi).toBe(true);

    await addOption(id, flavour.id, { name: "Ваниль", extraPrice: 0 });
    await addOption(id, flavour.id, { name: "Шоколад", extraPrice: "5000" });
    await addOption(id, decor.id, { name: "Цэцэг", extraPrice: 15000 });
    [flavour, decor] = (await getPricingConfig(id)).groups;
    expect(flavour.options.map((o) => [o.name, o.extraPrice])).toEqual([["Ваниль", 0], ["Шоколад", 5000]]);

    expect((await updateOption(id, flavour.options[1].id, { name: "Хар шоколад", extraPrice: 7000 })).ok).toBe(true);
    expect((await updateGroup(id, decor.id, { name: "Чимэглэл", multi: false })).ok).toBe(true);
    await moveGroup(id, decor.id, "up");
    expect((await getPricingConfig(id)).groups.map((g) => [g.name, g.multi])).toEqual([["Чимэглэл", false], ["Амт", false]]);

    expect((await deleteOption(id, flavour.options[0].id)).ok).toBe(true);
    expect((await deleteGroup(id, decor.id)).ok).toBe(true);
    expect(await db.cakeOption.count()).toBe(1); // decor's option went with its group
  });

  it(`caps groups at ${PRICING_LIMITS.groups} and options at ${PRICING_LIMITS.optionsPerGroup}`, async () => {
    const id = await bakeryId();
    for (let i = 0; i < PRICING_LIMITS.groups; i++) await addGroup(id, { name: `G${i}` });
    expect(await addGroup(id, { name: "extra" })).toEqual({ ok: false, error: "LIMIT_REACHED" });
    const group = (await getPricingConfig(id)).groups[0];
    for (let i = 0; i < PRICING_LIMITS.optionsPerGroup; i++) await addOption(id, group.id, { name: `O${i}`, extraPrice: 0 });
    expect(await addOption(id, group.id, { name: "extra", extraPrice: 0 })).toEqual({ ok: false, error: "LIMIT_REACHED" });
  });

  it("cannot add to or edit another bakery's groups and options", async () => {
    const mine = await bakeryId();
    const theirs = await bakeryId();
    await addGroup(theirs, { name: "Амт" });
    const g = (await getPricingConfig(theirs)).groups[0];
    await addOption(theirs, g.id, { name: "Ваниль", extraPrice: 0 });
    const o = (await getPricingConfig(theirs)).groups[0].options[0];

    expect(await addOption(mine, g.id, { name: "x", extraPrice: 0 })).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await updateGroup(mine, g.id, { name: "x" })).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await deleteGroup(mine, g.id)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await updateOption(mine, o.id, { name: "x", extraPrice: 1 })).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await deleteOption(mine, o.id)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect((await getPricingConfig(theirs)).groups[0].options[0].name).toBe("Ваниль");
  });

  it("rejects invalid input", async () => {
    const id = await bakeryId();
    expect(await addGroup(id, { name: "" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    await addGroup(id, { name: "Амт" });
    const g = (await getPricingConfig(id)).groups[0];
    expect(await addOption(id, g.id, { name: "x", extraPrice: -5 })).toEqual({ ok: false, error: "INVALID_INPUT" });
  });
});

describe("setMinLeadDays", () => {
  beforeEach(resetDatabase);

  it("accepts 0-60 days", async () => {
    const id = await bakeryId();
    expect((await setMinLeadDays(id, "0")).ok).toBe(true);
    expect((await getPricingConfig(id)).minLeadDays).toBe(0);
    expect((await setMinLeadDays(id, 60)).ok).toBe(true);
    expect(await setMinLeadDays(id, 61)).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await setMinLeadDays(id, "two")).toEqual({ ok: false, error: "INVALID_INPUT" });
  });
});
