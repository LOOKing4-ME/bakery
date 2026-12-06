import { describe, expect, it } from "vitest";
import { readTheme } from "./theme";

describe("readTheme", () => {
  it.each([
    ["light", "light"],
    ["dark", "dark"],
  ] as const)("keeps a saved %s choice", (value, want) => {
    expect(readTheme(value)).toBe(want);
  });

  it.each([undefined, "", "DARK", "blue", "dark; light"])("follows the device for %j", (value) => {
    expect(readTheme(value)).toBeNull();
  });
});
