import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../test/db";
import { consumeRateLimit, pruneRateLimits } from "./rate-limit";

const t0 = new Date("2026-11-18T10:00:00.000Z");
const at = (sec: number) => new Date(t0.getTime() + sec * 1000);

describe("consumeRateLimit", () => {
  beforeEach(resetDatabase);

  it("allows up to the limit, then blocks", async () => {
    for (let i = 1; i <= 3; i++) {
      const r = await consumeRateLimit("login:1.2.3.4", 3, 60, at(i));
      expect(r.allowed).toBe(true);
      expect(r.remaining).toBe(3 - i);
    }
    const blocked = await consumeRateLimit("login:1.2.3.4", 3, 60, at(10));
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(50);
  });

  it("resets in the next window", async () => {
    await consumeRateLimit("k", 1, 60, at(0));
    expect((await consumeRateLimit("k", 1, 60, at(1))).allowed).toBe(false);
    expect((await consumeRateLimit("k", 1, 60, at(61))).allowed).toBe(true);
  });

  it("keeps keys independent", async () => {
    await consumeRateLimit("a", 1, 60, at(0));
    expect((await consumeRateLimit("b", 1, 60, at(0))).allowed).toBe(true);
  });

  it("counts concurrent calls atomically", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => consumeRateLimit("burst", 5, 60, at(0))),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
  });

  it("prunes old windows", async () => {
    await consumeRateLimit("old", 1, 60, at(0));
    await consumeRateLimit("new", 1, 60, at(600));
    expect(await pruneRateLimits(at(300))).toBe(1);
  });
});
