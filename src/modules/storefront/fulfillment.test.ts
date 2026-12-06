import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { getFulfillment, saveFulfillment } from "./fulfillment";

async function bakeryId() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: `f-${user.id.slice(-8)}`, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  await db.bakery.update({ where: { id: r.value.id }, data: { address: "ХУД, 3-р хороо" } });
  return r.value.id;
}

const both = { pickupEnabled: true, deliveryEnabled: true, deliveryFee: "5000", deliveryDistricts: ["khan_uul", "bayangol", "khan_uul"] };

describe("fulfillment", () => {
  beforeEach(resetDatabase);

  it("defaults to pickup only, at the profile address", async () => {
    const id = await bakeryId();
    expect(await getFulfillment(id)).toEqual({
      pickup: { enabled: true, address: "ХУД, 3-р хороо" },
      delivery: { enabled: false, fee: 0, districts: [] },
      depositPercent: 50,
    });
  });

  it("saves delivery with a fee and de-duplicated districts in platform order", async () => {
    const id = await bakeryId();
    expect(await saveFulfillment(id, both)).toEqual({ ok: true, value: undefined });
    expect((await getFulfillment(id)).delivery).toEqual({ enabled: true, fee: 5000, districts: ["bayangol", "khan_uul"] });
  });

  it("allows delivery only", async () => {
    const id = await bakeryId();
    expect((await saveFulfillment(id, { ...both, pickupEnabled: false })).ok).toBe(true);
    expect((await getFulfillment(id)).pickup.enabled).toBe(false);
  });

  it("refuses turning both off, and delivery without districts", async () => {
    const id = await bakeryId();
    expect(await saveFulfillment(id, { ...both, pickupEnabled: false, deliveryEnabled: false })).toEqual({
      ok: false,
      error: "NONE_ENABLED",
    });
    expect(await saveFulfillment(id, { ...both, deliveryDistricts: [] })).toEqual({ ok: false, error: "NO_DISTRICTS" });
    expect((await getFulfillment(id)).delivery.enabled).toBe(false); // nothing changed
  });

  it("saves the deposit share between 50% and 100%, and keeps it when the form leaves it out", async () => {
    const id = await bakeryId();
    expect((await saveFulfillment(id, { ...both, depositPercent: "70" })).ok).toBe(true);
    expect((await getFulfillment(id)).depositPercent).toBe(70);
    for (const bad of ["49", "101", "62.5", "x"]) {
      expect(await saveFulfillment(id, { ...both, depositPercent: bad })).toEqual({ ok: false, error: "INVALID_DEPOSIT" });
    }
    expect((await saveFulfillment(id, both)).ok).toBe(true);
    expect((await getFulfillment(id)).depositPercent).toBe(70);
  });

  it.each([
    ["negative fee", { deliveryFee: "-1" }],
    ["fractional fee", { deliveryFee: "1.5" }],
    ["unknown district", { deliveryDistricts: ["darkhan"] }],
    ["missing flags", { pickupEnabled: undefined }],
  ])("rejects %s", async (_label, change) => {
    const id = await bakeryId();
    expect(await saveFulfillment(id, { ...both, ...change })).toEqual({ ok: false, error: "INVALID_INPUT" });
  });
});

describe("the delivery answer given when opening", () => {
  beforeEach(resetDatabase);

  it("is not an offer, and the saved settings replace it", async () => {
    const { user } = await createUser();
    const r = await openBakery(user.id, { name: "Сайхан", slug: "wants-delivery", phone: "99112233", delivers: "yes" });
    if (!r.ok) throw new Error(r.error);
    const row = () => db.storefrontProfile.findUniqueOrThrow({ where: { bakeryId: r.value.id } });
    expect((await row()).deliveryWanted).toBe(true);
    expect((await getFulfillment(r.value.id)).delivery).toEqual({ enabled: false, fee: 0, districts: [] });
    await saveFulfillment(r.value.id, { ...both, deliveryEnabled: false });
    expect((await row()).deliveryWanted).toBe(false);
    await saveFulfillment(r.value.id, both);
    expect((await row()).deliveryWanted).toBe(true);
  });
});
