import { describe, expect, it } from "vitest";
import { offsetOf } from "./carousel-math";

describe("offsetOf", () => {
  it("puts the current card in the middle and the others on the nearer side", () => {
    expect([0, 1, 2, 3, 4].map((i) => offsetOf(i, 0, 5))).toEqual([0, 1, 2, -2, -1]);
    expect([0, 1, 2, 3, 4].map((i) => offsetOf(i, 3, 5))).toEqual([2, -2, -1, 0, 1]);
  });
  it("follows a drag between two places", () => {
    expect(offsetOf(1, 0.5, 5)).toBe(0.5);
    expect(offsetOf(4, 0.5, 5)).toBe(-1.5);
  });
  it("does not wrap two cards round", () => {
    expect([0, 1].map((i) => offsetOf(i, 1, 2))).toEqual([-1, 0]);
  });
});
