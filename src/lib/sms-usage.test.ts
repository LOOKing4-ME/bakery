import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// SPEC-notifications.md: SMS is only for OTP. Every other notice is an in-app notification.
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("SMS usage", () => {
  it("is limited to OTP codes", () => {
    const root = path.resolve(__dirname, "..");
    const senders = sources(root)
      .filter((f) => /\bsmsSender\(/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(root, f).replaceAll("\\", "/"))
      .sort();
    expect(senders).toEqual(["lib/sms.ts", "modules/identity/otp.ts"]);
  });
});
