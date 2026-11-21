import { describe, expect, it } from "vitest";
import { ubMonthDayTime } from "./ub-time";

describe("ubMonthDayTime", () => {
  it("writes month/day and 24-hour time in Ulaanbaatar (UTC+8), with Arabic numerals", () => {
    expect(ubMonthDayTime(new Date("2026-11-22T06:51:00Z"))).toBe("11/22 14:51");
    expect(ubMonthDayTime(new Date("2026-12-31T16:05:00Z"))).toBe("01/01 00:05");
  });
});
