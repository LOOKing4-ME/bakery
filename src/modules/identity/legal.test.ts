import { describe, expect, it } from "vitest";
import { checkAccountNumber, checkRegisterNo } from "./legal";

describe("checkRegisterNo", () => {
  it.each([
    ["individual", "УБ12345678", "УБ12345678"],
    ["individual", " уб12345678 ", "УБ12345678"],
    ["individual", "ӨҮ99001122", "ӨҮ99001122"],
    ["llc", "1234567", "1234567"],
    ["llc", " 7654321 ", "7654321"],
  ] as const)("%s %s -> %s", (type, input, expected) => {
    expect(checkRegisterNo(type, input)).toBe(expected);
  });

  it.each([
    ["individual", "UB12345678", "latin letters"],
    ["individual", "УБ1234567", "7 digits"],
    ["individual", "У12345678", "one letter"],
    ["individual", "1234567", "company number for a person"],
    ["llc", "УБ12345678", "person number for a company"],
    ["llc", "123456", "6 digits"],
    ["llc", "12345678", "8 digits"],
  ] as const)("rejects %s %s (%s)", (type, input, reason) => {
    expect(checkRegisterNo(type, input), reason).toBeNull();
  });
});

describe("checkAccountNumber", () => {
  it("accepts a valid Mongolian IBAN, with spaces and lowercase", () => {
    // MN + check digits + 4-digit bank code + 12-digit account; mod-97 checksum must equal 1.
    expect(checkAccountNumber("MN21 0005 0050 5123 4567")).toEqual({ value: "MN210005005051234567", last4: "4567" });
    expect(checkAccountNumber("mn210005005051234567")?.value).toBe("MN210005005051234567");
  });

  it("rejects an IBAN with a wrong checksum or length", () => {
    expect(checkAccountNumber("MN220005005051234567")).toBeNull();
    expect(checkAccountNumber("MN21000500505123456")).toBeNull();
    expect(checkAccountNumber("DE89370400440532013000")).toBeNull();
  });

  it("accepts an 8-16 digit bank account number", () => {
    expect(checkAccountNumber("5012 3456 78")).toEqual({ value: "5012345678", last4: "5678" });
    expect(checkAccountNumber("12345678")?.last4).toBe("5678");
  });

  it.each(["1234567", "12345678901234567", "12AB5678", ""])("rejects %s", (input) => {
    expect(checkAccountNumber(input)).toBeNull();
  });
});
