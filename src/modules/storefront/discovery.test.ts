import type { BakeryStatus, District, EventType } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { saveKind } from "../cake-builder/setup";
import { openBakery } from "../identity/bakery";
import { CARD_IMAGES, PAGE_SIZE, discoveryHref, listBakeries, parseDiscovery } from "./discovery";

async function bakery(
  slug: string,
  opts: {
    status?: BakeryStatus;
    district?: District;
    eventTypes?: EventType[];
    delivers?: District[];
    prices?: number[];
    name?: string;
  } = {},
) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: opts.name ?? slug.toUpperCase(), slug, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  const id = r.value.id;
  await db.bakery.update({ where: { id }, data: { status: opts.status ?? "approved", registerNo: "УБ12345678" } });
  await db.storefrontProfile.create({
    data: {
      bakeryId: id,
      district: opts.district,
      eventTypes: opts.eventTypes ?? [],
      deliveryEnabled: Boolean(opts.delivers?.length),
      deliveryDistricts: opts.delivers ?? [],
    },
  });
  if (opts.prices) await cakeReady(id, opts.prices);
  return id;
}

/** Ticks what «Өөрийн торт бүтээх» needs, with these base prices for the first sizes. */
async function cakeReady(bakeryId: string, prices = [45000]) {
  const on = (key: string, price = 0) => ({ key, on: true, price, minGrams: null });
  await saveKind(bakeryId, "shape", [on("round")]);
  await saveKind(bakeryId, "size", prices.map((p, i) => on(["1kg", "2kg", "3kg"][i], p)));
  await saveKind(bakeryId, "tier", [on("1")]);
  await saveKind(bakeryId, "flavor", [on("vanilla")]);
  await saveKind(bakeryId, "color", [on("white")]);
}

const slugs = async (filter: Parameters<typeof listBakeries>[0] = {}) =>
  (await listBakeries(filter)).items.map((b) => b.slug).sort();

describe("listBakeries", () => {
  beforeEach(resetDatabase);

  it("lists only approved bakeries, with public details and no price", async () => {
    await bakery("open-one", { district: "khan_uul", eventTypes: ["wedding"], prices: [80000, 45000] });
    await bakery("no-sizes");
    for (const status of ["draft", "pending", "suspended"] as const) await bakery(`hidden-${status}`, { status });

    const { items, total } = await listBakeries();
    expect(total).toBe(2);
    expect(items.map((b) => b.slug).sort()).toEqual(["no-sizes", "open-one"]);
    expect(items.find((b) => b.slug === "open-one")).toEqual({
      id: expect.any(String),
      slug: "open-one",
      name: "OPEN-ONE",
      district: "khan_uul",
      logoKey: null,
      delivers: false,
      custom: true,
      images: [],
    });
    expect(items.find((b) => b.slug === "no-sizes")?.custom).toBe(false);
    expect(JSON.stringify(items)).not.toContain("УБ12345678");
  });

  it("matches a district by location or by delivery", async () => {
    await bakery("in-khan-uul", { district: "khan_uul" });
    await bakery("delivers-there", { district: "bayangol", delivers: ["khan_uul"] });
    await bakery("elsewhere", { district: "bayangol", delivers: ["sukhbaatar"] });
    expect(await slugs({ districts: ["khan_uul"] })).toEqual(["delivers-there", "in-khan-uul"]);
  });

  it("filters by event type, and by both (spec: Хан-Уул + Хурим)", async () => {
    await bakery("wedding-khan-uul", { district: "khan_uul", eventTypes: ["wedding", "birthday"] });
    await bakery("birthday-khan-uul", { district: "khan_uul", eventTypes: ["birthday"] });
    await bakery("wedding-bayangol", { district: "bayangol", eventTypes: ["wedding"] });
    expect(await slugs({ eventTypes: ["wedding"] })).toEqual(["wedding-bayangol", "wedding-khan-uul"]);
    expect(await slugs({ districts: ["khan_uul"], eventTypes: ["wedding"] })).toEqual(["wedding-khan-uul"]);
  });

  it(`pages by ${PAGE_SIZE}`, async () => {
    for (let i = 0; i < PAGE_SIZE + 5; i++) await bakery(`shop-${String(i).padStart(2, "0")}`);
    const first = await listBakeries({ page: 1 });
    const second = await listBakeries({ page: 2 });
    expect([first.items.length, second.items.length]).toEqual([PAGE_SIZE, 5]);
    expect([first.total, first.pageCount]).toEqual([PAGE_SIZE + 5, 2]);
    expect(new Set([...first.items, ...second.items].map((b) => b.slug)).size).toBe(PAGE_SIZE + 5);
    expect((await listBakeries({ page: 0 })).page).toBe(1);
    expect((await listBakeries({ page: 99 })).items).toEqual([]);
  });

  it("reports one page when there is nothing", async () => {
    expect(await listBakeries({ districts: ["nalaikh"] })).toEqual({ items: [], total: 0, page: 1, pageCount: 1 });
  });
});

describe("listBakeries: several filters, search and card details", () => {
  beforeEach(resetDatabase);

  it("matches any of several districts or events, and all kinds of filter together", async () => {
    await bakery("wedding-khan", { district: "khan_uul", eventTypes: ["wedding"] });
    await bakery("kids-bayan", { district: "bayangol", eventTypes: ["kids"], delivers: ["bayangol"] });
    await bakery("corp-khan", { district: "khan_uul", eventTypes: ["corporate"] });
    expect(await slugs({ eventTypes: ["wedding", "kids"] })).toEqual(["kids-bayan", "wedding-khan"]);
    expect(await slugs({ districts: ["khan_uul", "bayangol"], eventTypes: ["kids", "corporate"] })).toEqual(["corp-khan", "kids-bayan"]);
    expect(await slugs({ districts: [], eventTypes: [] })).toHaveLength(3);
  });

  it("filters by delivery; with districts, by delivery to them", async () => {
    await bakery("no-delivery", { district: "khan_uul" });
    await bakery("to-bayangol", { district: "khan_uul", delivers: ["bayangol"] });
    await bakery("to-khan", { district: "bayangol", delivers: ["khan_uul"] });
    const off = await bakery("switched-off", { district: "khan_uul", delivers: ["khan_uul"] });
    await db.storefrontProfile.update({ where: { bakeryId: off }, data: { deliveryEnabled: false } });
    expect(await slugs({ delivery: true })).toEqual(["to-bayangol", "to-khan"]);
    expect(await slugs({ delivery: true, districts: ["khan_uul"] })).toEqual(["to-khan"]);
    const { items } = await listBakeries();
    expect(items.filter((b) => b.delivers).map((b) => b.slug).sort()).toEqual(["to-bayangol", "to-khan"]);
  });

  it("searches names without regard to case, as plain text, approved bakeries only", async () => {
    await bakery("nomin", { name: "Номин Бялуу" });
    await bakery("draft-nomin", { name: "Номин ноорог", status: "draft" });
    await bakery("percent", { name: "100% Торт" });
    expect(await slugs({ q: "номин" })).toEqual(["nomin"]);
    expect(await slugs({ q: "  БЯЛУУ " })).toEqual(["nomin"]);
    expect(await slugs({ q: "%" })).toEqual(["percent"]);
    expect(await slugs({ q: "_" })).toEqual([]);
    expect(await slugs({ q: "   " })).toHaveLength(2);
  });

  it("finds bakeries by district name too, and keeps only custom-cake bakeries on request", async () => {
    const khan = await bakery("in-khan", { district: "khan_uul", name: "Нэг" });
    await bakery("in-bayangol", { district: "bayangol", name: "Хоёр" });
    await bakery("khan-named", { district: "bayangol", name: "Хан Бялуу" });
    expect(await slugs({ q: "хан-уул" })).toEqual(["in-khan"]);
    expect(await slugs({ q: "Хан" })).toEqual(["in-khan", "khan-named"]);
    expect(await slugs({ q: "х" })).toEqual(["in-bayangol", "khan-named"]); // one letter matches names only
    expect(await slugs({ custom: true })).toEqual([]);
    await cakeReady(khan);
    expect(await slugs({ custom: true })).toEqual(["in-khan"]);
    expect(await slugs({ custom: true, q: "баянгол" })).toEqual([]);
    // Unticking an essential, or saying no to custom cakes, closes it again.
    await saveKind(khan, "color", [{ key: "white", on: false, price: 0, minGrams: null }]);
    expect(await slugs({ custom: true })).toEqual([]);
    await saveKind(khan, "color", [{ key: "white", on: true, price: 0, minGrams: null }]);
    await db.storefrontProfile.update({ where: { bakeryId: khan }, data: { customCakes: false } });
    expect(await slugs({ custom: true })).toEqual([]);
    expect((await listBakeries()).items.find((b) => b.slug === "in-khan")?.custom).toBe(false);
  });

  it("shows product photos: one of each product first, at most five, never hidden or unavailable ones", async () => {
    const id = await bakery("photos");
    const product = (name: string, position: number, imageKeys: string[], available = true) =>
      db.product.create({ data: { bakeryId: id, name, price: 1000, position, imageKeys, available } });
    await product("A", 0, ["a1", "a2", "a3"]);
    await product("B", 1, ["b-hidden", "b2"]);
    await product("C", 2, ["c1"], false);
    await product("D", 3, ["d1", "d2"]);
    await product("E", 4, []);
    await db.hiddenImage.create({ data: { imageKey: "b-hidden", bakeryId: id } });
    expect((await listBakeries()).items[0].images).toEqual(["a1", "b2", "d1", "a2", "d2"]);
    expect(CARD_IMAGES).toBe(5);
  });

  it("reads every card's products in one query", async () => {
    const spy = vi.spyOn(db.product, "findMany");
    for (let i = 0; i < 4; i++) await bakery(`many-${i}`);
    await listBakeries();
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

describe("parseDiscovery and discoveryHref", () => {
  it("reads single and repeated values, ignores anything unknown, and keeps old links working", () => {
    expect(parseDiscovery({ district: "khan_uul", event: "wedding" })).toEqual({
      q: "",
      districts: ["khan_uul"],
      eventTypes: ["wedding"],
      delivery: false,
      custom: false,
      page: 1,
    });
    expect(parseDiscovery({ district: ["khan_uul", "toString", "khan_uul"], event: ["kids", "__proto__"], delivery: "1", q: " торт ", page: "3" })).toEqual({
      q: "торт",
      districts: ["khan_uul"],
      eventTypes: ["kids"],
      delivery: true,
      custom: false,
      page: 3,
    });
    expect(parseDiscovery({ q: ["a", "b"], page: "-2", delivery: "yes" })).toEqual({ q: "a", districts: [], eventTypes: [], delivery: false, custom: false, page: 1 });
    expect(parseDiscovery({ custom: "1" }).custom).toBe(true);
    expect(parseDiscovery({ custom: "yes" }).custom).toBe(false);
    expect(parseDiscovery({ q: "x".repeat(200) }).q).toHaveLength(80);
  });

  it("builds a link that parses back to the same filter", () => {
    const f = parseDiscovery({ district: ["khan_uul", "bayangol"], event: "kids", delivery: "1", custom: "1", q: "бялуу & торт" });
    const href = discoveryHref({ ...f, page: 2 });
    const u = new URL(href, "http://x");
    expect(parseDiscovery({ district: u.searchParams.getAll("district"), event: u.searchParams.getAll("event"), delivery: u.searchParams.get("delivery")!, custom: u.searchParams.get("custom")!, q: u.searchParams.get("q")!, page: u.searchParams.get("page")! })).toEqual({ ...f, page: 2 });
    expect(discoveryHref(parseDiscovery({}))).toBe("/");
  });
});

describe("suggestBakeries", () => {
  beforeEach(resetDatabase);

  it("gives at most four open bakeries by name or district, nothing for an empty box", async () => {
    for (const n of ["Нэг", "Хоёр", "Гурав", "Дөрөв", "Тав"]) await bakery(`s-${n.length}-${Math.random().toString(36).slice(2, 6)}`, { name: `${n} Бялуу`, district: "khan_uul" });
    await bakery("hidden-one", { name: "Нуусан Бялуу", status: "pending" });
    const { suggestBakeries } = await import("./discovery");
    expect(await suggestBakeries("  ")).toEqual([]);
    const found = await suggestBakeries("бялуу");
    expect(found).toHaveLength(4);
    expect(found.every((s) => s.district === "Хан-Уул")).toBe(true);
    expect(found.map((s) => s.name)).not.toContain("Нуусан Бялуу");
    expect((await suggestBakeries("хан-уул")).length).toBe(4);
  });
});
