import { describe, expect, it } from "vitest";
import { hashSecret, verifySecret } from "./hash";

describe("hashSecret / verifySecret", () => {
  it("uses argon2id and verifies the right secret", async () => {
    const h = await hashSecret("correct horse");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verifySecret(h, "correct horse")).toBe(true);
  });

  it("rejects a wrong secret", async () => {
    const h = await hashSecret("correct horse");
    expect(await verifySecret(h, "wrong horse")).toBe(false);
  });

  it("returns false for a malformed hash instead of throwing", async () => {
    expect(await verifySecret("not-a-hash", "x")).toBe(false);
  });

  it("salts: same input gives different hashes", async () => {
    expect(await hashSecret("a")).not.toBe(await hashSecret("a"));
  });
});
