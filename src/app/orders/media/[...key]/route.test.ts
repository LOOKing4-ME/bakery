import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { db } = await import("@/lib/db");
const { imageStore } = await import("@/lib/images/store");
const { resetDatabase } = await import("../../../../../test/db");
const { createUser } = await import("../../../../../test/factories");
const { resetNext } = await import("../../../../../test/next-mock");
const { openBakery } = await import("@/modules/identity/bakery");
const { createSession } = await import("@/modules/identity/session");
const { setSessionCookie } = await import("@/modules/identity/session-cookie");
const { GET } = await import("./route");

const call = (key: string) => GET(new Request(`http://test/orders/media/${key}`), { params: Promise.resolve({ key: key.split("/") }) });

async function signIn(userId: string | null) {
  resetNext();
  if (!userId) return;
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

describe("GET /orders/media/[...key]", () => {
  beforeEach(resetDatabase);

  it("serves an order photo privately to its participants and 404s everyone else", async () => {
    const { user: owner } = await createUser();
    const { user: customer } = await createUser();
    const { user: stranger } = await createUser();
    const b = await openBakery(owner.id, { name: "Зураг", slug: "om-shop", phone: "99112233" });
    if (!b.ok) throw new Error(b.error);
    const key = await imageStore("private").put(Buffer.from("order-photo"));
    await db.order.create({
      data: {
        code: "MDIA-2222",
        bakeryId: b.value.id,
        customerId: customer.id,
        kind: "custom",
        eventDate: new Date("2026-12-01T00:00:00Z"),
        fulfillment: "pickup",
        referenceKeys: [key],
      },
    });

    for (const who of [customer.id, owner.id]) {
      await signIn(who);
      const res = await call(key);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(res.headers.get("content-type")).toBe("image/webp");
      expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("order-photo");
    }
    for (const who of [stranger.id, null]) {
      await signIn(who);
      const res = await call(key);
      expect(res.status).toBe(404);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    }
    await imageStore("private").delete(key);
  });

  it("serves a chat photo to both participants only, and never through /media", async () => {
    const { postMessage } = await import("@/modules/custom-order/chat");
    const { GET: publicGet } = await import("../../../media/[...key]/route");
    const sharp = (await import("sharp")).default;
    const { user: owner } = await createUser();
    const { user: customer } = await createUser();
    const { user: stranger } = await createUser();
    const b = await openBakery(owner.id, { name: "Чат зураг", slug: "om-chat", phone: "99112244" });
    if (!b.ok) throw new Error(b.error);
    await db.order.create({
      data: { code: "CHTP-2222", bakeryId: b.value.id, customerId: customer.id, kind: "custom", eventDate: new Date("2099-12-01T00:00:00Z"), fulfillment: "pickup" },
    });
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#2a9d8f" } }).png().toBuffer();
    const r = await postMessage({ id: customer.id, bakeryId: null, roles: ["customer"] }, "CHTP-2222", { body: "" }, [png]);
    if (!r.ok) throw new Error(r.error);
    const [key] = (await db.orderMessage.findUniqueOrThrow({ where: { id: r.value.id } })).imageKeys;

    for (const who of [customer.id, owner.id]) {
      await signIn(who);
      expect((await call(key)).status).toBe(200);
    }
    await signIn(stranger.id);
    expect((await call(key)).status).toBe(404);
    const viaPublic = await publicGet(new Request(`http://test/media/${key}`), { params: Promise.resolve({ key: [key] }) });
    expect(viaPublic.status).toBe(404);
    await imageStore("private").delete(key);
  });

  it("does not serve public storefront images or anything that is not a key", async () => {
    const { user } = await createUser();
    await signIn(user.id);
    const publicKey = await imageStore().put(Buffer.from("logo"));
    for (const key of [publicKey, "AAAAAAAAAAAAAAAAAAAAAA.webp", "../../.env", "a/b.webp"]) {
      expect((await call(key)).status).toBe(404);
    }
    await imageStore().delete(publicKey);
  });
});
