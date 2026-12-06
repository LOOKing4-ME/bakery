import { describe, expect, it } from "vitest";
import { shortName } from "./names";

describe("shortName", () => {
  it("keeps the given name and only the initial of the other", () => {
    expect(shortName("Сараа Батболд")).toBe("Сараа Б.");
    expect(shortName("Б. Сараа")).toBe("Сараа Б.");
    expect(shortName("Б Сараа")).toBe("Сараа Б.");
    expect(shortName("  Сараа   Батболд  Дорж ")).toBe("Сараа Б.");
    expect(shortName("Сараа")).toBe("Сараа");
  });

  it("never shows a long or empty name in full", () => {
    expect(shortName("")).toBe("Захиалагч");
    expect(shortName("А".repeat(31))).toHaveLength(20);
  });
});
