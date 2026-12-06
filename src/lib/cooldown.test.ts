import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../test/db";
import { claimCooldown } from "./cooldown";

const t0 = new Date("2026-11-18T10:00:30Z");
const at = (s: number) => new Date(t0.getTime() + s * 1000);

describe("claimCooldown", () => {
  beforeEach(resetDatabase);

  it("blocks until the period has passed, regardless of clock-window boundaries", async () => {
    expect(await claimCooldown("k", 60, at(0))).toBe(true);
    expect(await claimCooldown("k", 60, at(29))).toBe(false); // crosses a minute boundary
    expect(await claimCooldown("k", 60, at(59))).toBe(false);
    expect(await claimCooldown("k", 60, at(60))).toBe(true);
  });

  it("keeps keys independent", async () => {
    expect(await claimCooldown("a", 60, at(0))).toBe(true);
    expect(await claimCooldown("b", 60, at(0))).toBe(true);
  });

  it("lets exactly one of many concurrent claims through", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => claimCooldown("burst", 60, at(0))));
    expect(results.filter(Boolean)).toHaveLength(1);
  });
});
