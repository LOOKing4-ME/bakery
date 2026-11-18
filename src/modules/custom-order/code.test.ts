import { describe, expect, it } from "vitest";
import { CODE_ALPHABET, isOrderCode, newOrderCode, normalizeOrderCode } from "./code";

describe("order codes", () => {
  it("look like XXXX-XXXX from an alphabet without look-alike characters", () => {
    for (let i = 0; i < 200; i++) {
      const code = newOrderCode();
      expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
      expect(isOrderCode(code)).toBe(true);
    }
    for (const c of "01ILO") expect(CODE_ALPHABET).not.toContain(c);
  });

  it("are not predictable: no repeats in a few thousand", () => {
    const seen = new Set(Array.from({ length: 5000 }, newOrderCode));
    expect(seen.size).toBe(5000);
  });

  it("accept what people type (lower case, no dash, spaces) and refuse anything else", () => {
    expect(normalizeOrderCode(" k7q2m9xd ")).toBe("K7Q2-M9XD");
    expect(normalizeOrderCode("k7q2-m9xd")).toBe("K7Q2-M9XD");
    for (const bad of ["", "K7Q2-M9X", "K7Q2-M9XD1", "K7Q2-M9X0", "../etc", "toString"]) {
      expect(normalizeOrderCode(bad)).toBeNull();
      expect(isOrderCode(bad)).toBe(false);
    }
  });
});
