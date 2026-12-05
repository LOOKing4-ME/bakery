import { describe, expect, it } from "vitest";
import type { ChoiceRow } from "./quote";
import { defaultDraft, icingOf, restoreDraft, visibleSteps, withSize, withTier } from "./steps";

const row = (kind: ChoiceRow["kind"], key: string, price = 0, minGrams: number | null = null): ChoiceRow => ({ kind, key, name: null, hex: null, price, minGrams, active: true });
const essentials = [row("shape", "round"), row("size", "1kg", 45000), row("tier", "1"), row("flavor", "vanilla"), row("color", "white")];

describe("visibleSteps", () => {
  it("skips steps with one choice and an empty Чимэглэл, keeps the note and photos", () => {
    expect(visibleSteps(essentials).map((s) => s.id)).toEqual(["writing", "photos"]);
    expect(visibleSteps(essentials).find((s) => s.id === "writing")?.name).toBe("Тайлбар");
    const more = [...essentials, row("size", "2kg", 80000), row("flavor", "chocolate"), row("decoration", "fruit"), row("writing", "text")];
    expect(visibleSteps(more).map((s) => s.id)).toEqual(["shape", "flavor", "decoration", "writing", "photos"]);
    expect(visibleSteps(more).find((s) => s.id === "writing")?.name).toBe("Бичиг");
  });
});

describe("drafts", () => {
  const rows = [...essentials, row("size", "3kg", 100000), row("tier", "2", 15000, 3000), row("writing", "text", 3000)];

  it("starts on the first choices, and moves off a tier the size cannot carry", () => {
    const d = defaultDraft(rows);
    expect(d.sel).toMatchObject({ shape: "round", size: "1kg", tiers: "1", flavor: "vanilla", color: "white", decorations: [] });
    const big = withSize(rows, { ...d.sel, tiers: "2" }, "3kg");
    expect(big.tiers).toBe("2");
    expect(withSize(rows, big, "1kg").tiers).toBe("1");
  });

  it("moves up to the smallest size that carries a picked tier, or refuses when none does", () => {
    const d = defaultDraft(rows).sel; // 1 кг, 1 tier
    expect(withTier(rows, d, "2")).toMatchObject({ size: "3kg", tiers: "2" });
    expect(withTier(rows, { ...d, size: "3kg" }, "1")).toMatchObject({ size: "3kg", tiers: "1" });
    expect(withTier(rows.filter((r) => r.key !== "3kg"), d, "2")).toBeNull();
    expect(withTier(rows, d, "9")).toBeNull();
  });

  it("restores only a draft the bakery can still price", () => {
    const sel = { ...defaultDraft(rows).sel, size: "3kg", tiers: "2", text: "Мэнд" };
    expect(restoreDraft(rows, { sel, notes: { flavor: "Бага чихэртэй", writing: "Самартай", other: "x" } })).toEqual({ sel, notes: { flavor: "Бага чихэртэй", writing: "Самартай" } });
    expect(restoreDraft(rows, { sel: { ...sel, flavor: "oreo" } })).toEqual(defaultDraft(rows));
    expect(restoreDraft(rows, { sel: { ...sel, size: "1kg" } })).toEqual(defaultDraft(rows)); // tier too big
    expect(restoreDraft(rows, "junk")).toEqual(defaultDraft(rows));
    expect(restoreDraft(rows, { sel: { ...sel, decorations: "fruit" } })).toEqual(defaultDraft(rows));
  });

  it("draws the picked custom colour, or a safe one", () => {
    expect(icingOf({ ...defaultDraft(rows).sel, color: "custom", customColor: "#123456" })).toBe("#123456");
    expect(icingOf({ ...defaultDraft(rows).sel, color: "custom", customColor: "red" })).toMatch(/^#/);
  });
});
