import { describe, expect, it, vi } from "vitest";

// The route imports the storefront module index, which also exports server actions.
vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
import { imageStore } from "@/lib/images/store";
import { GET } from "./route";

const call = (key: string) => GET(new Request(`http://test/media/${key}`), { params: Promise.resolve({ key: key.split("/") }) });

describe("GET /media/[...key]", () => {
  it("serves a stored image with safe, short-lived caching", async () => {
    const key = await imageStore().put(Buffer.from("fake-webp"));
    const res = await call(key);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("fake-webp");
    await imageStore().delete(key);
  });

  it("never serves images from the private (order) store", async () => {
    const key = await imageStore("private").put(Buffer.from("order-photo"));
    expect((await call(key)).status).toBe(404);
    expect((await imageStore("private").read(key))?.toString()).toBe("order-photo");
    await imageStore("private").delete(key);
  });

  it("is 404 for unknown keys and anything that is not a key", async () => {
    for (const key of ["AAAAAAAAAAAAAAAAAAAAAA.webp", "../../.env", "..%2F.env", "x.webp", "a/b.webp"]) {
      expect((await call(key)).status).toBe(404);
    }
  });
});

describe("hidden images", () => {
  it("answer 404 while hidden and are served again when shown", async () => {
    const { db } = await import("@/lib/db");
    const { resetDatabase } = await import("../../../../test/db");
    const { createUser } = await import("../../../../test/factories");
    const { openBakery } = await import("@/modules/identity/bakery");
    await resetDatabase();
    const { user } = await createUser();
    const r = await openBakery(user.id, { name: "Сайхан", slug: "media-shop", phone: "99112233" });
    if (!r.ok) throw new Error(r.error);
    const key = await imageStore().put(Buffer.from("fake-webp"));
    await db.storefrontProfile.create({ data: { bakeryId: r.value.id, logoKey: key } });

    await db.hiddenImage.create({ data: { imageKey: key, bakeryId: r.value.id } });
    expect((await call(key)).status).toBe(404);
    await db.hiddenImage.delete({ where: { imageKey: key } });
    expect((await call(key)).status).toBe(200);
    await imageStore().delete(key);
  });
});
