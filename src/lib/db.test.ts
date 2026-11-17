import { describe, expect, it } from "vitest";
import { db } from "./db";

describe("db", () => {
  it("connects to the test database", async () => {
    const [row] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    expect(row.name).toBe("bakery_test");
  });
});
