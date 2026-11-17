import { describe, expect, it } from "vitest";
import { type PricingConfig, computeQuote } from "./quote";

const config: PricingConfig = {
  minLeadDays: 3,
  sizes: [
    { id: "s1", name: "1 кг", servings: 8, basePrice: 45_000 },
    { id: "s2", name: "2 кг", servings: 16, basePrice: 80_000 },
  ],
  groups: [
    {
      id: "g-flavour",
      name: "Амт",
      multi: false,
      options: [
        { id: "o-vanilla", name: "Ваниль", extraPrice: 0 },
        { id: "o-choc", name: "Шоколад", extraPrice: 5_000 },
      ],
    },
    {
      id: "g-decor",
      name: "Чимэглэл",
      multi: true,
      options: [
        { id: "o-flowers", name: "Цэцгэн чимэглэл", extraPrice: 15_000 },
        { id: "o-text", name: "Бичиг", extraPrice: 3_000 },
      ],
    },
  ],
};

describe("computeQuote", () => {
  it("adds the size base price and each picked add-on (spec example: 100,000₮)", () => {
    expect(computeQuote(config, { sizeId: "s2", optionIds: ["o-choc", "o-flowers"] })).toEqual({
      ok: true,
      value: {
        sizeName: "2 кг",
        base: 80_000,
        lines: [
          { group: "Амт", label: "Шоколад", amount: 5_000 },
          { group: "Чимэглэл", label: "Цэцгэн чимэглэл", amount: 15_000 },
        ],
        total: 100_000,
        minLeadDays: 3,
      },
    });
  });

  it("allows several picks in a multi group and none at all", () => {
    const r = computeQuote(config, { sizeId: "s1", optionIds: ["o-flowers", "o-text"] });
    expect(r.ok && r.value.total).toBe(63_000);
    const plain = computeQuote(config, { sizeId: "s1", optionIds: [] });
    expect(plain.ok && plain.value).toMatchObject({ total: 45_000, lines: [] });
  });

  it("lists lines in the bakery's group and option order, whatever order they were picked", () => {
    const r = computeQuote(config, { sizeId: "s1", optionIds: ["o-text", "o-choc", "o-flowers"] });
    expect(r.ok && r.value.lines.map((l) => l.label)).toEqual(["Шоколад", "Цэцгэн чимэглэл", "Бичиг"]);
  });

  it.each([
    ["an unknown size", { sizeId: "nope", optionIds: [] }, "UNKNOWN_SIZE"],
    ["an option of another bakery", { sizeId: "s1", optionIds: ["foreign"] }, "UNKNOWN_OPTION"],
    ["two picks in a single-choice group", { sizeId: "s1", optionIds: ["o-vanilla", "o-choc"] }, "TOO_MANY_IN_GROUP"],
    ["the same option twice", { sizeId: "s1", optionIds: ["o-text", "o-text"] }, "DUPLICATE_OPTION"],
  ])("rejects %s", (_label, selection, error) => {
    expect(computeQuote(config, selection)).toEqual({ ok: false, error });
  });

  it("refuses when the bakery has no sizes", () => {
    expect(computeQuote({ ...config, sizes: [] }, { sizeId: "s1", optionIds: [] })).toEqual({
      ok: false,
      error: "NO_PRICING",
    });
  });
});
