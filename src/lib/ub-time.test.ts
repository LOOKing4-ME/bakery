import { describe, expect, it } from "vitest";
import { ubDayLabel, ubMonthDayTime, ubTime } from "./ub-time";

describe("ubMonthDayTime", () => {
  it("writes month/day and 24-hour time in Ulaanbaatar (UTC+8), with Arabic numerals", () => {
    expect(ubMonthDayTime(new Date("2026-11-22T06:51:00Z"))).toBe("11/22 14:51");
    expect(ubMonthDayTime(new Date("2026-12-31T16:05:00Z"))).toBe("01/01 00:05");
  });
});

describe("ubDayLabel and ubTime", () => {
  const now = new Date("2026-11-23T02:00:00Z"); // 10:00 on the 23rd in Ulaanbaatar
  it("names days by the Ulaanbaatar calendar", () => {
    expect(ubDayLabel(new Date("2026-11-22T16:00:00Z"), now)).toBe("Өнөөдөр"); // midnight there
    expect(ubDayLabel(new Date("2026-11-22T15:59:00Z"), now)).toBe("Өчигдөр");
    expect(ubDayLabel(new Date("2026-11-20T05:00:00Z"), now)).toBe("11 сарын 20");
    expect(ubDayLabel(new Date("2025-12-31T15:00:00Z"), now)).toBe("2025 оны 12 сарын 31");
  });
  it("gives the time alone", () => {
    expect(ubTime(new Date("2026-11-22T06:51:00Z"))).toBe("14:51");
  });
});
