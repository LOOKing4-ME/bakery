import { describe, expect, it } from "vitest";
import { isInternalPath, safeHref } from "./href";

describe("isInternalPath", () => {
  it("accepts paths on this site", () => {
    for (const p of ["/", "/orders/K7Q2-M9XD", "/dashboard/orders/K7Q2-M9XD?tab=new", "/notifications#top"]) expect(isInternalPath(p)).toBe(true);
  });

  it("refuses anything that could leave the site", () => {
    for (const p of ["", "orders", "//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/ok\nLocation: x", "/a\u0000b", " /orders"])
      expect(isInternalPath(p), JSON.stringify(p)).toBe(false);
  });
});

describe("safeHref", () => {
  it("falls back to the home page", () => {
    expect(safeHref("/orders/X")).toBe("/orders/X");
    expect(safeHref("//evil.example")).toBe("/");
  });
});
