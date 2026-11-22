import { describe, expect, it } from "vitest";
import { CHAT_GRACE_DAYS, DEPOSIT_WINDOW_HOURS, balanceFor, chatOpen, depositFor, earliestDate, isDue, ubToday } from "./rules";

const at = (iso: string) => new Date(iso);
const day = (ymd: string) => new Date(`${ymd}T00:00:00Z`);

describe("depositFor / balanceFor", () => {
  it.each([
    [100_000, 50, 50_000],
    [99_999, 50, 50_000], // rounds up
    [100_001, 60, 60_001], // 60000.6 → up
    [85_000, 100, 85_000],
    [1, 50, 1],
    [0, 50, 0],
  ])("total %i at %i%% → deposit %i", (total, percent, deposit) => {
    expect(depositFor(total, percent)).toBe(deposit);
    expect(balanceFor(total, percent)).toBe(total - deposit);
  });

  it("refuses percentages outside 50–100 and non-integer amounts", () => {
    expect(() => depositFor(100, 49)).toThrow();
    expect(() => depositFor(100, 101)).toThrow();
    expect(() => depositFor(100, 55.5)).toThrow();
    expect(() => depositFor(-1, 50)).toThrow();
    expect(() => depositFor(10.5, 50)).toThrow();
  });
});

describe("ubToday / earliestDate (Asia/Ulaanbaatar, UTC+8)", () => {
  it("uses the Ulaanbaatar calendar day around midnight", () => {
    expect(ubToday(at("2026-11-18T15:59:59Z"))).toEqual(day("2026-11-18")); // 23:59:59 UB
    expect(ubToday(at("2026-11-18T16:00:00Z"))).toEqual(day("2026-11-19")); // 00:00 UB next day
    expect(ubToday(at("2026-11-18T00:30:00Z"))).toEqual(day("2026-11-18")); // still 18th in UTC and UB
  });

  it("adds lead days to the UB day, across month and year ends", () => {
    expect(earliestDate(at("2026-11-18T15:59:59Z"), 1)).toEqual(day("2026-11-19"));
    expect(earliestDate(at("2026-11-18T16:00:00Z"), 1)).toEqual(day("2026-11-20"));
    expect(earliestDate(at("2026-11-29T20:00:00Z"), 2)).toEqual(day("2026-12-02"));
    expect(earliestDate(at("2026-12-31T17:00:00Z"), 0)).toEqual(day("2027-01-01"));
  });
});

describe("isDue", () => {
  const event = day("2026-11-20");

  it("is due once the event day has passed in UB, not on the day itself", () => {
    const open = { status: "quoted" as const, eventDate: event, depositDueAt: null };
    expect(isDue(open, at("2026-11-20T15:59:59Z"))).toBe(false); // 23:59 on the 20th in UB
    expect(isDue(open, at("2026-11-20T16:00:00Z"))).toBe(true); // 00:00 on the 21st in UB
  });

  it("is due when the deposit window ends while awaiting the deposit", () => {
    const due = at("2026-11-19T10:00:00Z");
    const waiting = { status: "awaiting_deposit" as const, eventDate: event, depositDueAt: due };
    expect(isDue(waiting, at("2026-11-19T09:59:59Z"))).toBe(false);
    expect(isDue(waiting, due)).toBe(true);
  });

  it("is never due for closed orders", () => {
    for (const status of ["declined", "cancelled", "expired"] as const)
      expect(isDue({ status, eventDate: day("2020-01-01"), depositDueAt: null }, at("2026-11-18T00:00:00Z"))).toBe(false);
  });

  it("never expires an order that has been paid for", () => {
    for (const status of ["in_progress", "awaiting_balance", "ready", "handed_over"] as const)
      expect(isDue({ status, eventDate: day("2020-01-01"), depositDueAt: at("2020-01-01T00:00:00Z") }, at("2026-11-18T00:00:00Z"))).toBe(false);
  });

  it("uses a 24-hour deposit window", () => {
    expect(DEPOSIT_WINDOW_HOURS).toBe(24);
  });
});

describe("chatOpen", () => {
  it("is open while the order is open", () => {
    expect(chatOpen({ status: "requested", closedAt: null }, at("2030-01-01T00:00:00Z"))).toBe(true);
    expect(chatOpen({ status: "awaiting_deposit", closedAt: null }, at("2030-01-01T00:00:00Z"))).toBe(true);
    for (const status of ["in_progress", "awaiting_balance", "ready"] as const)
      expect(chatOpen({ status, closedAt: null }, at("2030-01-01T00:00:00Z"))).toBe(true);
  });

  it("counts a handover as closing the order: 7 more days to write", () => {
    const closedAt = at("2026-11-18T10:00:00Z");
    expect(chatOpen({ status: "handed_over", closedAt }, at("2026-11-25T09:59:59Z"))).toBe(true);
    expect(chatOpen({ status: "handed_over", closedAt }, at("2026-11-25T10:00:00Z"))).toBe(false);
  });

  it("stays open for 7 days after the order closes, then is read-only", () => {
    const closedAt = at("2026-11-18T10:00:00Z");
    expect(CHAT_GRACE_DAYS).toBe(7);
    expect(chatOpen({ status: "declined", closedAt }, at("2026-11-25T09:59:59Z"))).toBe(true);
    expect(chatOpen({ status: "declined", closedAt }, at("2026-11-25T10:00:00Z"))).toBe(false);
  });

  it("treats a closed order without a close time as read-only", () => {
    expect(chatOpen({ status: "cancelled", closedAt: null }, at("2026-11-18T10:00:00Z"))).toBe(false);
  });
});
