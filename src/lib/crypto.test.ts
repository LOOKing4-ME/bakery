import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decrypt, encrypt, randomToken, sha256 } from "./crypto";

describe("encrypt / decrypt", () => {
  it("round-trips", () => {
    const c = encrypt("MN580005005123456789");
    expect(c.startsWith("v1:")).toBe(true);
    expect(c).not.toContain("123456789");
    expect(decrypt(c)).toBe("MN580005005123456789");
  });

  it("uses a fresh IV each time", () => {
    expect(encrypt("same")).not.toBe(encrypt("same"));
  });

  it("fails with a different key", () => {
    const other = randomBytes(32).toString("base64");
    expect(() => decrypt(encrypt("secret"), other)).toThrow();
  });

  it("fails when the ciphertext is tampered with", () => {
    const [v, iv, tag, ct] = encrypt("secret").split(":");
    const flipped = Buffer.from(ct, "base64url");
    flipped[0] ^= 0xff;
    expect(() => decrypt([v, iv, tag, flipped.toString("base64url")].join(":"))).toThrow();
  });

  it("rejects unknown formats", () => {
    expect(() => decrypt("v2:a:b:c")).toThrow(/format/);
    expect(() => decrypt("garbage")).toThrow(/format/);
  });

  it("rejects keys that are not 32 bytes", () => {
    expect(() => encrypt("x", Buffer.alloc(16).toString("base64"))).toThrow(/32 bytes/);
  });
});

describe("randomToken / sha256", () => {
  it("produces unique url-safe tokens", () => {
    const t = randomToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(t);
  });

  it("hashes deterministically", () => {
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
