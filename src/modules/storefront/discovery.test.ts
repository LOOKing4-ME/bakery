import type { BakeryStatus, District, EventType } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { PAGE_SIZE, listBakeries } from "./discovery";

async function bakery(
  slug: string,
  opts: {
    status?: BakeryStatus;
    district?: District;
    eventTypes?: EventType[];
    delivers?: District[];
    prices?: number[];
  } = {},
) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: slug.toUpperCase(), slug, phone: "99112233" });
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
  for (const [i, p] of (opts.prices ?? []).entries()) {
    await db.cakeSize.create({ data: { bakeryId: id, name: `S${i}`, basePrice: p } });
  }
  return id;
}

const slugs = async (filter: Parameters<typeof listBakeries>[0] = {}) =>
  (await listBakeries(filter)).items.map((b) => b.slug).sort();

describe("listBakeries", () => {
  beforeEach(resetDatabase);

  it("lists only approved bakeries, with their cheapest base price", async () => {
    await bakery("open-one", { district: "khan_uul", eventTypes: ["wedding"], prices: [80000, 45000] });
    await bakery("no-sizes");
    for (const status of ["draft", "pending", "suspended"] as const) await bakery(`hidden-${status}`, { status });

    const { items, total } = await listBakeries();
    expect(total).toBe(2);
    expect(items.map((b) => b.slug).sort()).toEqual(["no-sizes", "open-one"]);
    expect(items.find((b) => b.slug === "open-one")).toEqual({
      slug: "open-one",
      name: "OPEN-ONE",
      district: "khan_uul",
      eventTypes: ["wedding"],
      logoKey: null,
      minBasePrice: 45000,
    });
    expect(items.find((b) => b.slug === "no-sizes")?.minBasePrice).toBeNull();
    expect(JSON.stringify(items)).not.toContain("УБ12345678");
  });

  it("matches a district by location or by delivery", async () => {
    await bakery("in-khan-uul", { district: "khan_uul" });
    await bakery("delivers-there", { district: "bayangol", delivers: ["khan_uul"] });
    await bakery("elsewhere", { district: "bayangol", delivers: ["sukhbaatar"] });
    expect(await slugs({ district: "khan_uul" })).toEqual(["delivers-there", "in-khan-uul"]);
  });

  it("filters by event type, and by both (spec: Хан-Уул + Хурим)", async () => {
    await bakery("wedding-khan-uul", { district: "khan_uul", eventTypes: ["wedding", "birthday"] });
    await bakery("birthday-khan-uul", { district: "khan_uul", eventTypes: ["birthday"] });
    await bakery("wedding-bayangol", { district: "bayangol", eventTypes: ["wedding"] });
    expect(await slugs({ eventType: "wedding" })).toEqual(["wedding-bayangol", "wedding-khan-uul"]);
    expect(await slugs({ district: "khan_uul", eventType: "wedding" })).toEqual(["wedding-khan-uul"]);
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
    expect(await listBakeries({ district: "nalaikh" })).toEqual({ items: [], total: 0, page: 1, pageCount: 1 });
  });
});
