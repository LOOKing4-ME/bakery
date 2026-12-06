import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { addOwnFlavor, cakeReady, listChoices, missingFor, saveKind } from "./setup";

let bakeryId: string;

beforeEach(async () => {
  await resetDatabase();
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Торт", slug: "cake-setup", phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  bakeryId = r.value.id;
});

const on = (key: string, price = 0, minGrams: number | null = null) => ({ key, on: true, price, minGrams });

async function essentials() {
  await saveKind(bakeryId, "shape", [on("round")]);
  await saveKind(bakeryId, "size", [on("1kg", 45000), on("2kg", 80000)]);
  await saveKind(bakeryId, "tier", [on("1"), on("2", 15000, 2000)]);
  await saveKind(bakeryId, "flavor", [on("vanilla")]);
  await saveKind(bakeryId, "color", [on("white")]);
}

describe("saveKind", () => {
  it("ticks, prices and unticks without losing the price", async () => {
    expect(await saveKind(bakeryId, "decoration", [on("fruit", 10000), on("flower", 12000)])).toEqual({ ok: true, value: undefined });
    await saveKind(bakeryId, "decoration", [{ key: "fruit", on: false, price: 10000, minGrams: null }, on("flower", 13000)]);
    const rows = await listChoices(bakeryId);
    expect(rows.map((r) => [r.key, r.active, r.price])).toEqual([
      ["fruit", false, 10000],
      ["flower", true, 13000],
    ]);
  });

  it("keeps the minimum weight on tiers only", async () => {
    await saveKind(bakeryId, "tier", [on("2", 15000, 2000)]);
    await saveKind(bakeryId, "shape", [on("round", 0, 500)]);
    const rows = await listChoices(bakeryId);
    expect(rows.find((r) => r.kind === "tier")?.minGrams).toBe(2000);
    expect(rows.find((r) => r.kind === "shape")?.minGrams).toBeNull();
  });

  it("refuses keys not in the catalog, a size without a base price, bad numbers and repeats", async () => {
    expect(await saveKind(bakeryId, "shape", [on("star")])).toEqual({ ok: false, error: "UNKNOWN_KEY" });
    expect(await saveKind(bakeryId, "flavor", [on("own:nobody")])).toEqual({ ok: false, error: "UNKNOWN_KEY" });
    expect(await saveKind(bakeryId, "size", [on("1kg", 0)])).toEqual({ ok: false, error: "NO_BASE_PRICE" });
    expect(await saveKind(bakeryId, "size", [{ key: "1kg", on: false, price: 0, minGrams: null }])).toEqual({ ok: true, value: undefined });
    expect(await saveKind(bakeryId, "shape", [on("round", -1)])).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await saveKind(bakeryId, "shape", [on("round", 1.5)])).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await saveKind(bakeryId, "shape", [on("round"), on("round")])).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await saveKind(bakeryId, "shape", "nope")).toEqual({ ok: false, error: "INVALID_INPUT" });
  });
});

describe("own flavours", () => {
  it("adds up to ten, then prices them like the rest", async () => {
    const r = await addOwnFlavor(bakeryId, { name: " Чацаргана ", hex: "#F0A030", price: 7000 });
    expect(r.ok).toBe(true);
    const key = r.ok ? r.value.key : "";
    expect(key).toMatch(/^own:/);
    expect(await saveKind(bakeryId, "flavor", [on(key, 8000)])).toEqual({ ok: true, value: undefined });
    expect((await listChoices(bakeryId)).find((x) => x.key === key)).toMatchObject({ name: "Чацаргана", hex: "#F0A030", price: 8000 });
    for (let i = 1; i < 10; i++) await addOwnFlavor(bakeryId, { name: `Амт ${i}`, hex: "#000000", price: 0 });
    expect(await addOwnFlavor(bakeryId, { name: "Илүү", hex: "#000000", price: 0 })).toEqual({ ok: false, error: "TOO_MANY" });
    expect(await addOwnFlavor(bakeryId, { name: "", hex: "#000000", price: 0 })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await addOwnFlavor(bakeryId, { name: "Х", hex: "red", price: 0 })).toEqual({ ok: false, error: "INVALID_INPUT" });
  });
});

describe("readiness", () => {
  it("names what is missing, and opens once the essentials are ticked", async () => {
    expect(missingFor(await listChoices(bakeryId))).toEqual(["shape", "size", "tier", "flavor", "color"]);
    expect(await cakeReady(bakeryId)).toBe(false);
    await essentials();
    expect(missingFor(await listChoices(bakeryId))).toEqual([]);
    expect(await cakeReady(bakeryId)).toBe(true);
  });

  it("needs a tier that some ticked size can carry", async () => {
    await essentials();
    await saveKind(bakeryId, "tier", [{ key: "1", on: false, price: 0, minGrams: null }, on("2", 15000, 3000)]);
    expect(missingFor(await listChoices(bakeryId))).toEqual(["tier"]);
  });

  it("is closed when the bakery does not take custom cakes", async () => {
    await essentials();
    await db.storefrontProfile.create({ data: { bakeryId, customCakes: false } });
    expect(await cakeReady(bakeryId)).toBe(false);
  });
});
