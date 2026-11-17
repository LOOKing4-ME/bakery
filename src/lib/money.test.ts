import { describe, expect, it } from "vitest";
import { formatMnt } from "./money";

describe("formatMnt", () => {
  it.each([
    [0, "0₮"],
    [500, "500₮"],
    [5_000, "5,000₮"],
    [100_000, "100,000₮"],
    [10_000_000, "10,000,000₮"],
  ])("%d -> %s", (amount, text) => {
    expect(formatMnt(amount)).toBe(text);
  });

  it("can prefix a sign for add-ons", () => {
    expect(formatMnt(5_000, { sign: true })).toBe("+5,000₮");
    expect(formatMnt(0, { sign: true })).toBe("+0₮");
  });

  it("refuses non-integers, so a rounding bug cannot hide", () => {
    expect(() => formatMnt(10.5)).toThrow();
    expect(() => formatMnt(Number.NaN)).toThrow();
  });
});
