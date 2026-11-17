import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it.each([
    ["88112233", "+97688112233"],
    ["8811 2233", "+97688112233"],
    ["+97688112233", "+97688112233"],
    ["+976 8811-2233", "+97688112233"],
    ["976 88112233", "+97688112233"],
    ["(9911) 2233", "+97699112233"],
    ["  95112233 ", "+97695112233"],
    ["60112233", "+97660112233"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each([
    ["", "empty"],
    ["8811223", "7 digits"],
    ["881122334", "9 digits"],
    ["11112233", "not a mobile prefix"],
    ["+1 4155552671", "foreign number"],
    ["8811abcd", "letters"],
    ["+97688112233x", "trailing junk"],
  ])("rejects %s (%s)", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});
