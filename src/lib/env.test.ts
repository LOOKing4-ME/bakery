import { describe, expect, it } from "vitest";
import { env, parseEnv } from "./env";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5433/db",
  DATA_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
  APP_URL: "http://localhost:3000",
};

describe("env", () => {
  it("loads the test environment", () => {
    expect(env().DATABASE_URL).toContain("bakery_test");
    expect(env().SMS_DRIVER).toBe("memory");
  });

  it("rejects a key that is not 32 bytes", () => {
    expect(() => parseEnv({ ...base, DATA_ENCRYPTION_KEY: Buffer.alloc(16).toString("base64") })).toThrow(/32 bytes/);
  });

  it("keeps private order images in their own folder", () => {
    expect(parseEnv(base).PRIVATE_UPLOAD_DIR).toBe(".uploads-private");
    expect(() => parseEnv({ ...base, UPLOAD_DIR: "same", PRIVATE_UPLOAD_DIR: "./same/" })).toThrow(/PRIVATE_UPLOAD_DIR/);
  });

  it("refuses OUTBOX_DIR in production", () => {
    expect(() => parseEnv({ ...base, NODE_ENV: "production", OUTBOX_DIR: "x" })).toThrow(/OUTBOX_DIR/);
    expect(parseEnv({ ...base, NODE_ENV: "development", OUTBOX_DIR: "x" }).OUTBOX_DIR).toBe("x");
  });
});
