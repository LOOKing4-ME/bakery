import { describe, expect, it } from "vitest";
import { env } from "./env";

describe("env", () => {
  it("loads the test environment", () => {
    expect(env().DATABASE_URL).toContain("bakery_test");
    expect(env().SMS_DRIVER).toBe("memory");
  });
});
