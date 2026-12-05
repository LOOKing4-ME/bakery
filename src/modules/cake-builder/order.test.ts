import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { clearNotices, notices } from "../../../test/notices";
import { openBakery } from "../identity/bakery";
import { saveFulfillment } from "../storefront/fulfillment";
import { createCakeOrder } from "./order";
import { saveKind, setLeadDays } from "./setup";

// 10:00 on 18 Nov in Ulaanbaatar; with 2 lead days the earliest day is 20 Nov.
const NOW = new Date("2026-11-18T02:00:00Z");
const on = (key: string, price = 0, minGrams: number | null = null) => ({ key, on: true, price, minGrams });

let bakeryId: string;
let ownerId: string;

beforeEach(async () => {
  await resetDatabase();
  clearNotices();
  const { user } = await createUser({ phone: "+97699110000" });
  ownerId = user.id;
  const r = await openBakery(user.id, { name: "Торт", slug: "cake-shop", phone: "99110000" });
  if (!r.ok) throw new Error(r.error);
  bakeryId = r.value.id;
  await db.bakery.update({ where: { id: bakeryId }, data: { status: "approved" } });
  await saveKind(bakeryId, "shape", [on("round")]);
  await saveKind(bakeryId, "size", [on("1kg", 45000), on("2kg", 80000)]);
  await saveKind(bakeryId, "tier", [on("1"), on("2", 15000, 2000)]);
  await saveKind(bakeryId, "flavor", [on("vanilla"), on("chocolate", 5000)]);
  await saveKind(bakeryId, "color", [on("white"), on("custom", 3000)]);
  await saveKind(bakeryId, "decoration", [on("flower", 15000)]);
  await saveKind(bakeryId, "writing", [on("text", 3000)]);
  await setLeadDays(bakeryId, 2);
  await saveFulfillment(bakeryId, { pickupEnabled: true, deliveryEnabled: false, deliveryFee: 0, deliveryDistricts: [] });
});

const cake = (extra: Record<string, unknown> = {}) => ({
  shape: "round",
  size: "2kg",
  tiers: "2",
  flavor: "chocolate",
  color: "white",
  decorations: ["flower"],
  text: "Мэнд",
  cakeNotes: { flavor: "Бага чихэртэй", writing: "Самартай" },
  slot: "12–14",
  eventDate: "2026-11-20",
  fulfillment: "pickup",
  note: "Орой авна",
  ...extra,
});

describe("createCakeOrder", () => {
  it("prices the cake again on the server and keeps what it looks like", async () => {
    const { user } = await createUser();
    const r = await createCakeOrder(user.id, "cake-shop", { ...cake(), total: 1, price: 1 }, [], NOW);
    expect(r.ok).toBe(true);
    const order = await db.order.findFirstOrThrow({ include: { events: true } });
    expect(order).toMatchObject({ kind: "custom", status: "requested", note: "Орой авна", fulfillment: "pickup" });
    const estimate = order.estimate as Record<string, unknown> & { cake: Record<string, unknown> };
    expect(estimate.total).toBe(80000 + 15000 + 5000 + 15000 + 3000);
    expect(estimate.sizeName).toBe("2 кг");
    expect(estimate.cake).toMatchObject({ slot: "12–14", note: "Амт: Бага чихэртэй\nСамартай", text: "Мэнд", grams: 2000, decorations: ["flower"] });
    expect(order.events.map((e) => e.to)).toEqual(["requested"]);
    expect((await notices()).map((n) => n.href)).toContain(`/dashboard/orders/${r.ok ? r.value.code : ""}`);
  });

  it("refuses what the bakery does not offer, a tier the size cannot carry, a bad colour or slot", async () => {
    const { user } = await createUser();
    const refused = async (extra: Record<string, unknown>) => {
      const r = await createCakeOrder(user.id, "cake-shop", cake(extra), [], NOW);
      return r.ok ? "ok" : r.error;
    };
    expect(await refused({ flavor: "oreo" })).toBe("INVALID_SELECTION");
    expect(await refused({ size: "1kg" })).toBe("INVALID_SELECTION"); // 2 tiers from 2 кг
    expect(await refused({ decorations: ["flower", "flower"] })).toBe("INVALID_SELECTION");
    expect(await refused({ color: "custom", customColor: "red" })).toBe("INVALID_SELECTION");
    expect(await refused({ slot: "08–10" })).toBe("INVALID_INPUT");
    expect(await refused({ eventDate: "2026-11-19" })).toBe("DATE_TOO_EARLY");
    expect(await refused({ fulfillment: "delivery", district: "bayanzurkh", address: "Хаяг" })).toBe("DELIVERY_UNAVAILABLE");
    expect(await db.order.count()).toBe(0);
  });

  it("is closed for the owner, an unapproved bakery and one that paused custom cakes", async () => {
    expect((await createCakeOrder(ownerId, "cake-shop", cake(), [], NOW)).ok).toBe(false);
    const { user } = await createUser();
    await db.storefrontProfile.update({ where: { bakeryId }, data: { customCakes: false } });
    expect(await createCakeOrder(user.id, "cake-shop", cake(), [], NOW)).toEqual({ ok: false, error: "NO_PRICING" });
    await db.bakery.update({ where: { id: bakeryId }, data: { status: "suspended" } });
    expect(await createCakeOrder(user.id, "cake-shop", cake(), [], NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});
