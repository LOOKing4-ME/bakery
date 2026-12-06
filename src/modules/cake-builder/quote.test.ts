import { describe, expect, it } from "vitest";
import { CATALOG, type Kind } from "./catalog";
import { type CakeSelection, type ChoiceRow, gramsOf, innerOf, labelOf, quoteCake } from "./quote";

const row = (kind: Kind, key: string, price = 0, extra: Partial<ChoiceRow> = {}): ChoiceRow => ({
  kind,
  key,
  name: null,
  hex: null,
  price,
  minGrams: null,
  active: true,
  ...extra,
});

const ROWS: ChoiceRow[] = [
  row("shape", "round"),
  row("shape", "heart", 5000),
  row("size", "1kg", 45000),
  row("size", "2kg", 80000),
  row("size", "3kg", 0), // ticked without a base price: never sold
  row("tier", "1"),
  row("tier", "2", 15000, { minGrams: 2000 }),
  row("flavor", "vanilla"),
  row("flavor", "chocolate", 5000),
  row("flavor", "own:abc", 7000, { name: "Чацаргана", hex: "#f0a030" }),
  row("color", "white"),
  row("color", "custom", 3000),
  row("color", "pink", 0, { active: false }),
  row("decoration", "fruit", 10000),
  row("decoration", "flower", 12000),
  row("writing", "text", 2000),
];

const base: CakeSelection = { shape: "round", size: "1kg", tiers: "1", flavor: "vanilla", color: "white", decorations: [] };

describe("quoteCake", () => {
  it("prices the base size alone when every other choice is free", () => {
    expect(quoteCake(ROWS, base)).toEqual({ ok: true, value: { sizeName: "1 кг", base: 45000, lines: [], total: 45000 } });
  });

  it("adds every priced choice, several decorations and the writing", () => {
    const r = quoteCake(ROWS, { ...base, shape: "heart", size: "2kg", tiers: "2", flavor: "chocolate", decorations: ["fruit", "flower"], text: "Төрсөн өдрийн мэнд!" });
    expect(r).toEqual({
      ok: true,
      value: {
        sizeName: "2 кг",
        base: 80000,
        lines: [
          { group: "Хэлбэр", label: "Зүрх", amount: 5000 },
          { group: "Давхар", label: "2 давхар", amount: 15000 },
          { group: "Амт", label: "Шоколад", amount: 5000 },
          { group: "Чимэглэл", label: "Жимс", amount: 10000 },
          { group: "Чимэглэл", label: "Цэцэг", amount: 12000 },
          { group: "Бичиг", label: "Тортон дээрх бичиг", amount: 2000 },
        ],
        total: 129000,
      },
    });
  });

  it("uses the тогооч's own flavour with its own name", () => {
    const r = quoteCake(ROWS, { ...base, flavor: "own:abc" });
    expect(r.ok && r.value.lines).toEqual([{ group: "Амт", label: "Чацаргана", amount: 7000 }]);
  });

  it("refuses choices the bakery does not make, has switched off, or has not priced", () => {
    expect(quoteCake(ROWS, { ...base, shape: "square" })).toEqual({ ok: false, error: "UNKNOWN_CHOICE" });
    expect(quoteCake(ROWS, { ...base, color: "pink" })).toEqual({ ok: false, error: "UNKNOWN_CHOICE" });
    expect(quoteCake(ROWS, { ...base, size: "3kg" })).toEqual({ ok: false, error: "UNKNOWN_CHOICE" });
    expect(quoteCake(ROWS, { ...base, decorations: ["candle"] })).toEqual({ ok: false, error: "UNKNOWN_CHOICE" });
    expect(quoteCake(ROWS, { ...base, flavor: "own:other" })).toEqual({ ok: false, error: "UNKNOWN_CHOICE" });
    expect(quoteCake([], base)).toEqual({ ok: false, error: "UNKNOWN_CHOICE" });
  });

  it("keeps a tier off a cake too small for it", () => {
    expect(quoteCake(ROWS, { ...base, tiers: "2" })).toEqual({ ok: false, error: "TIER_TOO_SMALL" });
    expect(quoteCake(ROWS, { ...base, size: "2kg", tiers: "2" }).ok).toBe(true);
  });

  it("checks the custom colour, the decorations and the writing", () => {
    expect(quoteCake(ROWS, { ...base, color: "custom" })).toEqual({ ok: false, error: "BAD_COLOR" });
    expect(quoteCake(ROWS, { ...base, color: "custom", customColor: "red" })).toEqual({ ok: false, error: "BAD_COLOR" });
    expect(quoteCake(ROWS, { ...base, color: "custom", customColor: "#A1B2C3" }).ok).toBe(true);
    expect(quoteCake(ROWS, { ...base, customColor: "nonsense" }).ok).toBe(true); // ignored unless custom
    expect(quoteCake(ROWS, { ...base, decorations: ["fruit", "fruit"] })).toEqual({ ok: false, error: "DUPLICATE" });
    expect(quoteCake(ROWS, { ...base, text: "x".repeat(21) })).toEqual({ ok: false, error: "TEXT_TOO_LONG" });
    expect(quoteCake(ROWS, { ...base, text: "ө".repeat(20) }).ok).toBe(true);
    expect(quoteCake(ROWS, { ...base, text: "   " })).toEqual({ ok: true, value: { sizeName: "1 кг", base: 45000, lines: [], total: 45000 } });
    expect(quoteCake(ROWS.filter((r) => r.kind !== "writing"), { ...base, text: "Сайн" })).toEqual({ ok: false, error: "UNKNOWN_CHOICE" });
  });
});

describe("catalog helpers", () => {
  it("name, sponge colour and weight", () => {
    expect(labelOf({ kind: "size", key: "1_5kg", name: null })).toBe("1.5 кг");
    expect(labelOf({ kind: "flavor", key: "own:x", name: null })).toBe("own:x");
    expect(labelOf({ kind: "shape", key: "gone", name: null })).toBe("gone");
    expect(innerOf({ key: "chocolate", hex: null })).toBe("#6b3a22");
    expect(innerOf({ key: "own:x", hex: "#123456" })).toBe("#123456");
    expect(innerOf({ key: "own:x", hex: null })).toBe("#f3dfae");
    expect(innerOf({ key: "gone", hex: null })).toBe("#f3dfae");
    expect(gramsOf("8kg")).toBe(8000);
    expect(gramsOf("9kg")).toBe(0);
  });
  it("every catalog entry has a name", () => {
    for (const kind of Object.keys(CATALOG) as Kind[]) for (const v of Object.values(CATALOG[kind])) expect(v.label.length).toBeGreaterThan(0);
  });
});
