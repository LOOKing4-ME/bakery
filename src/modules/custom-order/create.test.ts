import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { imageStore } from "@/lib/images/store";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { saveFulfillment } from "../storefront/fulfillment";
import { getPricingConfig } from "../storefront/pricing";
import { addGroup, addOption, addSize, setMinLeadDays } from "../storefront/pricing-admin";
import { ORDER_LIMITS, createCustomOrder } from "./create";
import { isOrderCode } from "./code";

// 10:00 on 18 Nov in Ulaanbaatar. With minLeadDays = 2 the earliest event day is 20 Nov.
const NOW = new Date("2026-11-18T02:00:00Z");

let png: Buffer;
const photo = async () => (png ??= await sharp({ create: { width: 40, height: 40, channels: 3, background: "#e9c46a" } }).png().toBuffer());

async function shop(opts: { status?: "approved" | "pending" | "suspended"; pricing?: boolean } = {}) {
  const { user: owner } = await createUser({ phone: "+97699110000" });
  const r = await openBakery(owner.id, { name: "Сайхан", slug: "co-shop", phone: "99110000" });
  if (!r.ok) throw new Error(r.error);
  const bakeryId = r.value.id;
  await db.bakery.update({ where: { id: bakeryId }, data: { status: opts.status ?? "approved", address: "БЗД, 26-р хороо" } });
  if (opts.pricing !== false) {
    await addSize(bakeryId, { name: "20 см", servings: "10", basePrice: "80000" });
    await addGroup(bakeryId, { name: "Чимэглэл", multi: "on" });
    const config = await getPricingConfig(bakeryId);
    await addOption(bakeryId, config.groups[0].id, { name: "Цэцэг", extraPrice: "15000" });
    await addOption(bakeryId, config.groups[0].id, { name: "Бичиг", extraPrice: "5000" });
  }
  await setMinLeadDays(bakeryId, 2);
  await saveFulfillment(bakeryId, { pickupEnabled: true, deliveryEnabled: true, deliveryFee: 10000, deliveryDistricts: ["bayanzurkh"] });
  const config = await getPricingConfig(bakeryId);
  return {
    owner,
    bakeryId,
    sizeId: config.sizes[0]?.id ?? "none",
    optionIds: config.groups[0]?.options.map((o) => o.id) ?? [],
  };
}

async function customer() {
  return (await createUser()).user;
}

const request = (s: { sizeId: string; optionIds: string[] }, extra: Record<string, unknown> = {}) => ({
  sizeId: s.sizeId,
  optionIds: s.optionIds,
  eventDate: "2026-11-20",
  eventType: "birthday",
  fulfillment: "delivery",
  district: "bayanzurkh",
  address: "13-р хороолол, 5-р байр, 12 тоот",
  note: "Ягаан өнгөтэй, «Төрсөн өдрийн мэнд» гэж бичнэ.",
  ...extra,
});

describe("createCustomOrder", () => {
  beforeEach(async () => {
    await resetDatabase();
    await clearNotices();
  });

  it("stores a request with the server's price, never the client's, and tells the тогооч", async () => {
    const s = await shop();
    const c = await customer();
    const r = await createCustomOrder(c.id, "CO-SHOP", request(s, { total: 1, deliveryFee: 0 }), [await photo()], NOW);
    if (!r.ok) throw new Error(r.error);
    expect(isOrderCode(r.value.code)).toBe(true);

    const order = await db.order.findUniqueOrThrow({ where: { code: r.value.code }, include: { events: true } });
    expect(order).toMatchObject({
      bakeryId: s.bakeryId,
      customerId: c.id,
      kind: "custom",
      status: "requested",
      eventDate: new Date("2026-11-20T00:00:00Z"),
      eventType: "birthday",
      fulfillment: "delivery",
      district: "bayanzurkh",
      address: "13-р хороолол, 5-р байр, 12 тоот",
      deliveryFee: 10000,
      note: "Ягаан өнгөтэй, «Төрсөн өдрийн мэнд» гэж бичнэ.",
    });
    expect(order.estimate).toMatchObject({
      sizeId: s.sizeId,
      optionIds: s.optionIds,
      sizeName: "20 см",
      base: 80000,
      total: 100000,
      lines: [
        { group: "Чимэглэл", label: "Цэцэг", amount: 15000 },
        { group: "Чимэглэл", label: "Бичиг", amount: 5000 },
      ],
    });
    expect(order.events).toEqual([expect.objectContaining({ from: null, to: "requested", actorId: c.id })]);

    // Reference photos live only in the private store.
    expect(order.referenceKeys).toHaveLength(1);
    expect(await imageStore("private").read(order.referenceKeys[0])).not.toBeNull();
    expect(await imageStore("public").read(order.referenceKeys[0])).toBeNull();

    expect((await notices())).toEqual([{ to: "+97699110000", text: expect.stringContaining(r.value.code), href: expect.stringMatching(/^\/dashboard\/orders\/[2-9A-Z]{4}-[2-9A-Z]{4}$/) }]);
  });

  it("keeps no address or fee for pickup and allows an empty event type and note", async () => {
    const s = await shop();
    const c = await customer();
    const r = await createCustomOrder(
      c.id,
      "co-shop",
      request(s, { fulfillment: "pickup", district: "bayanzurkh", address: "ignored", eventType: "", note: "", optionIds: [] }),
      [],
      NOW,
    );
    if (!r.ok) throw new Error(r.error);
    const order = await db.order.findUniqueOrThrow({ where: { code: r.value.code } });
    expect(order).toMatchObject({ fulfillment: "pickup", district: null, address: null, deliveryFee: 0, eventType: null, note: "" });
    expect(order.estimate).toMatchObject({ total: 80000, lines: [] });
  });

  it("uses the Ulaanbaatar day for the earliest event date", async () => {
    const s = await shop();
    const c = await customer();
    expect(await createCustomOrder(c.id, "co-shop", request(s, { eventDate: "2026-11-19" }), [], NOW)).toEqual({
      ok: false,
      error: "DATE_TOO_EARLY",
    });
    // 23:59 on the 18th in UB: the 20th is still allowed.
    expect((await createCustomOrder(c.id, "co-shop", request(s), [], new Date("2026-11-18T15:59:00Z"))).ok).toBe(true);
    // 00:00 on the 19th in UB: now the 21st is the earliest.
    expect(await createCustomOrder(c.id, "co-shop", request(s), [], new Date("2026-11-18T16:00:00Z"))).toEqual({
      ok: false,
      error: "DATE_TOO_EARLY",
    });
    expect(await createCustomOrder(c.id, "co-shop", request(s, { eventDate: "2027-12-01" }), [], NOW)).toEqual({
      ok: false,
      error: "DATE_TOO_LATE",
    });
  });

  it("refuses bakeries that cannot take the order", async () => {
    const c = await customer();
    expect(await createCustomOrder(c.id, "missing", request({ sizeId: "x", optionIds: [] }), [], NOW)).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
    const s = await shop({ status: "suspended" });
    expect(await createCustomOrder(c.id, "co-shop", request(s), [], NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    await db.bakery.update({ where: { id: s.bakeryId }, data: { status: "approved" } });
    expect(await createCustomOrder(s.owner.id, "co-shop", request(s), [], NOW)).toEqual({ ok: false, error: "OWN_BAKERY" });
  });

  it("refuses a bakery without pricing and selections it does not offer", async () => {
    const c = await customer();
    const s = await shop({ pricing: false });
    expect(await createCustomOrder(c.id, "co-shop", request(s), [], NOW)).toEqual({ ok: false, error: "NO_PRICING" });
    await addSize(s.bakeryId, { name: "16 см", servings: "", basePrice: "60000" });
    const sizeId = (await getPricingConfig(s.bakeryId)).sizes[0].id;
    expect(await createCustomOrder(c.id, "co-shop", request({ sizeId: "other", optionIds: [] }), [], NOW)).toEqual({
      ok: false,
      error: "INVALID_SELECTION",
    });
    expect(await createCustomOrder(c.id, "co-shop", request({ sizeId, optionIds: ["foreign"] }), [], NOW)).toEqual({
      ok: false,
      error: "INVALID_SELECTION",
    });
  });

  it("checks the hand-over rules of the bakery", async () => {
    const s = await shop();
    const c = await customer();
    const order = (extra: Record<string, unknown>) => createCustomOrder(c.id, "co-shop", request(s, extra), [], NOW);
    expect(await order({ district: "khan_uul" })).toEqual({ ok: false, error: "DISTRICT_NOT_SERVED" });
    expect(await order({ district: "" })).toEqual({ ok: false, error: "DISTRICT_NOT_SERVED" });
    expect(await order({ address: "  " })).toEqual({ ok: false, error: "ADDRESS_REQUIRED" });

    await saveFulfillment(s.bakeryId, { pickupEnabled: true, deliveryEnabled: false, deliveryFee: 0, deliveryDistricts: [] });
    expect(await order({})).toEqual({ ok: false, error: "DELIVERY_UNAVAILABLE" });
    await saveFulfillment(s.bakeryId, { pickupEnabled: false, deliveryEnabled: true, deliveryFee: 0, deliveryDistricts: ["bayanzurkh"] });
    expect(await order({ fulfillment: "pickup" })).toEqual({ ok: false, error: "PICKUP_UNAVAILABLE" });
  });

  it("validates the request fields and photos", async () => {
    const s = await shop();
    const c = await customer();
    const order = (extra: Record<string, unknown>, images: Uint8Array[] = []) =>
      createCustomOrder(c.id, "co-shop", request(s, extra), images, NOW);
    expect(await order({ note: "а".repeat(ORDER_LIMITS.note + 1) })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await order({ eventDate: "2026-02-30" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await order({ eventDate: "20.11.2026" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await order({ eventType: "toString" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await order({ fulfillment: "drone" })).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await order({ address: "а".repeat(301) })).toEqual({ ok: false, error: "INVALID_INPUT" });

    const six = await Promise.all(Array.from({ length: ORDER_LIMITS.images + 1 }, photo));
    expect(await order({}, six)).toEqual({ ok: false, error: "TOO_MANY_IMAGES" });
    expect(await order({}, [await photo(), new TextEncoder().encode("not an image")])).toEqual({
      ok: false,
      error: "NOT_AN_IMAGE",
    });
    // Nothing was stored for the refused requests.
    expect(await db.order.count()).toBe(0);
  });

  it("allows five requests an hour per customer", async () => {
    const s = await shop();
    const c = await customer();
    for (let i = 0; i < ORDER_LIMITS.perHour; i++) expect((await createCustomOrder(c.id, "co-shop", request(s), [], NOW)).ok).toBe(true);
    expect(await createCustomOrder(c.id, "co-shop", request(s), [], NOW)).toEqual({ ok: false, error: "RATE_LIMITED" });
    const other = await customer();
    expect((await createCustomOrder(other.id, "co-shop", request(s), [], NOW)).ok).toBe(true);
  });

  it("keeps the order when the notification cannot be written", async () => {
    const s = await shop();
    const c = await customer();
    const spy = vi.spyOn(db.notification, "create").mockRejectedValueOnce(new Error("db down"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await createCustomOrder(c.id, "co-shop", request(s), [], NOW);
    expect(r.ok).toBe(true);
    expect(await db.order.count()).toBe(1);
    expect(error).toHaveBeenCalled();
    spy.mockRestore();
    error.mockRestore();
  });
});
