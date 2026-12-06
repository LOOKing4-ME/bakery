import { District as PrismaDistrict, EventType as PrismaEventType } from "@prisma/client";
import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { imageStore } from "@/lib/images/store";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { DISTRICTS, EVENT_TYPES } from "./labels";
import { getStorefrontProfile, removeBrandImage, saveIntro, setBrandImage } from "./profile";

async function bakeryId() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: `shop-${user.id.slice(-6)}`, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  return r.value.id;
}

const png = () => sharp({ create: { width: 64, height: 64, channels: 3, background: "#d4a373" } }).png().toBuffer();

describe("labels", () => {
  it("cover every database enum value", () => {
    expect(Object.keys(DISTRICTS).sort()).toEqual(Object.values(PrismaDistrict).sort());
    expect(Object.keys(EVENT_TYPES).sort()).toEqual(Object.values(PrismaEventType).sort());
  });
});

describe("saveIntro", () => {
  beforeEach(resetDatabase);

  it("returns defaults before anything is saved", async () => {
    const id = await bakeryId();
    expect(await getStorefrontProfile(id)).toMatchObject({
      about: "",
      hours: "",
      district: null,
      eventTypes: [],
      logoKey: null,
      coverKey: null,
    });
  });

  it("saves trimmed text, a district and de-duplicated event types", async () => {
    const id = await bakeryId();
    const r = await saveIntro(id, {
      about: "  Гар хийцийн торт  ",
      hours: " Да–Ба 10:00–19:00 ",
      district: "khan_uul",
      eventTypes: ["wedding", "birthday", "wedding"],
    });
    expect(r.ok).toBe(true);
    expect(await getStorefrontProfile(id)).toMatchObject({
      about: "Гар хийцийн торт",
      hours: "Да–Ба 10:00–19:00",
      district: "khan_uul",
      eventTypes: ["wedding", "birthday"],
    });
  });

  it("allows clearing the district", async () => {
    const id = await bakeryId();
    await saveIntro(id, { about: "", hours: "", district: "bayangol", eventTypes: [] });
    await saveIntro(id, { about: "", hours: "", district: "", eventTypes: [] });
    expect((await getStorefrontProfile(id)).district).toBeNull();
  });

  it.each([
    ["about too long", { about: "x".repeat(2001) }],
    ["hours too long", { hours: "x".repeat(201) }],
    ["unknown district", { district: "darkhan" }],
    ["unknown event type", { eventTypes: ["funeral"] }],
  ])("rejects %s", async (_label, change) => {
    const id = await bakeryId();
    expect(await saveIntro(id, { about: "", hours: "", district: "", eventTypes: [], ...change })).toEqual({
      ok: false,
      error: "INVALID_INPUT",
    });
  });
});

describe("brand images", () => {
  beforeEach(resetDatabase);

  it("stores a processed logo and replaces the old file on change", async () => {
    const id = await bakeryId();
    const first = await setBrandImage(id, "logo", await png());
    if (!first.ok) throw new Error(first.error);
    const firstKey = first.value.key;
    expect(await imageStore().read(firstKey)).not.toBeNull();

    const second = await setBrandImage(id, "logo", await png());
    if (!second.ok) throw new Error(second.error);
    expect((await getStorefrontProfile(id)).logoKey).toBe(second.value.key);
    expect(await imageStore().read(firstKey)).toBeNull(); // old file removed

    await removeBrandImage(id, "logo");
    expect((await getStorefrontProfile(id)).logoKey).toBeNull();
    expect(await imageStore().read(second.value.key)).toBeNull();
  });

  it("keeps logo and cover separate", async () => {
    const id = await bakeryId();
    await setBrandImage(id, "cover", await png());
    const profile = await getStorefrontProfile(id);
    expect(profile.coverKey).not.toBeNull();
    expect(profile.logoKey).toBeNull();
    await removeBrandImage(id, "cover");
  });

  it("refuses a non-image and leaves the current image in place", async () => {
    const id = await bakeryId();
    const ok = await setBrandImage(id, "logo", await png());
    if (!ok.ok) throw new Error(ok.error);
    expect(await setBrandImage(id, "logo", Buffer.from("<svg/>"))).toEqual({ ok: false, error: "NOT_AN_IMAGE" });
    expect((await getStorefrontProfile(id)).logoKey).toBe(ok.value.key);
    expect(await db.storefrontProfile.count()).toBe(1);
    await removeBrandImage(id, "logo");
  });
});
