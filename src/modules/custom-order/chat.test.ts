import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { imageStore } from "@/lib/images/store";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import type { Viewer } from "./access";
import { CHAT_LIMITS, postMessage, readThread, unreadByOrder, unreadTotal } from "./chat";
import { declineOrder } from "./baker";

// 10:00 on 18 Nov in Ulaanbaatar.
const NOW = new Date("2026-11-18T02:00:00Z");
const MIN = 60_000;
const DAY = 86_400_000;

let png: Buffer;
const photo = async () => (png ??= await sharp({ create: { width: 30, height: 30, channels: 3, background: "#f4a261" } }).png().toBuffer());

async function setup() {
  const { user: owner } = await createUser();
  const r = await openBakery(owner.id, { name: "Чат", slug: "chat-shop", phone: "99110000" });
  if (!r.ok) throw new Error(r.error);
  await db.bakery.update({ where: { id: r.value.id }, data: { status: "approved" } });
  const { user: customer } = await createUser({ name: "Сараа" });
  const order = await db.order.create({
    data: {
      code: "CHAT-2345",
      bakeryId: r.value.id,
      customerId: customer.id,
      kind: "custom",
      eventDate: new Date("2026-11-25T00:00:00Z"),
      fulfillment: "pickup",
    },
  });
  return {
    order,
    owner,
    customer,
    baker: { id: owner.id, bakeryId: r.value.id, roles: ["customer", "baker"] } as Viewer,
    viewer: { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer,
  };
}

beforeEach(async () => {
  await resetDatabase();
  await clearNotices();
});

describe("postMessage", () => {
  it("lets both sides write, with photos in the private store, and sends no notification", async () => {
    const s = await setup();
    expect((await postMessage(s.viewer, "chat-2345", { body: "  Ягаан өнгөтэй болох уу?  " }, [], NOW)).ok).toBe(true);
    const r = await postMessage(s.baker, s.order.code, { body: "" }, [await photo()], new Date(NOW.getTime() + MIN));
    expect(r.ok).toBe(true);

    const thread = await readThread(s.order, s.customer.id, new Date(NOW.getTime() + 2 * MIN));
    expect(thread).toMatchObject([
      { body: "Ягаан өнгөтэй болох уу?", from: "me", senderName: "Сараа", imageKeys: [] },
      { body: "", from: "baker", imageKeys: [expect.any(String)] },
    ]);
    expect(await imageStore("private").read(thread[1].imageKeys[0])).not.toBeNull();
    expect(await imageStore().read(thread[1].imageKeys[0])).toBeNull(); // never in the public store (/media)
    expect((await notices())).toEqual([]);
  });

  it("is NOT_FOUND for strangers and other bakeries", async () => {
    const s = await setup();
    const { user: stranger } = await createUser();
    const { user: otherOwner } = await createUser();
    const other = await openBakery(otherOwner.id, { name: "Өөр", slug: "chat-other", phone: "99110001" });
    if (!other.ok) throw new Error(other.error);
    for (const v of [
      { id: stranger.id, bakeryId: null, roles: ["customer"] },
      { id: otherOwner.id, bakeryId: other.value.id, roles: ["customer", "baker"] },
    ] as Viewer[]) {
      expect(await postMessage(v, s.order.code, { body: "сайн уу" }, [], NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    }
    expect(await db.orderMessage.count()).toBe(0);
  });

  it("checks length, emptiness and the number of photos", async () => {
    const s = await setup();
    const write = (body: unknown, images: Uint8Array[] = []) => postMessage(s.viewer, s.order.code, { body }, images, NOW);
    expect((await write("я".repeat(CHAT_LIMITS.body))).ok).toBe(true);
    expect(await write("я".repeat(CHAT_LIMITS.body + 1))).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await write("   ")).toEqual({ ok: false, error: "INVALID_INPUT" });
    expect(await write(42)).toEqual({ ok: false, error: "INVALID_INPUT" });
    const p = await photo();
    expect(await write("4 зураг", [p, p, p, p])).toEqual({ ok: false, error: "TOO_MANY_IMAGES" });
    expect(await write("зураг биш", [new TextEncoder().encode("hello")])).toEqual({ ok: false, error: "NOT_AN_IMAGE" });
  });

  it("stays writable for 7 days after the order closes, then read-only", async () => {
    const s = await setup();
    expect((await declineOrder(s.baker, s.order.code, { reason: "Тэр өдөр завгүй" }, NOW)).ok).toBe(true);
    expect((await postMessage(s.viewer, s.order.code, { body: "Ойлголоо" }, [], new Date(NOW.getTime() + 7 * DAY - MIN))).ok).toBe(true);
    expect(await postMessage(s.viewer, s.order.code, { body: "Дахиад" }, [], new Date(NOW.getTime() + 7 * DAY))).toEqual({
      ok: false,
      error: "CHAT_CLOSED",
    });
    // Still readable.
    expect(await readThread(s.order, s.owner.id, new Date(NOW.getTime() + 8 * DAY))).toHaveLength(1);
  });

  it("allows 30 messages per 10 minutes", async () => {
    const s = await setup();
    for (let i = 0; i < CHAT_LIMITS.perWindow; i++) {
      expect((await postMessage(s.viewer, s.order.code, { body: `#${i}` }, [], NOW)).ok).toBe(true);
    }
    expect(await postMessage(s.viewer, s.order.code, { body: "дахиад" }, [], NOW)).toEqual({ ok: false, error: "RATE_LIMITED" });
    expect((await postMessage(s.viewer, s.order.code, { body: "дараа" }, [], new Date(NOW.getTime() + 11 * MIN))).ok).toBe(true);
  });
});

describe("unread counts", () => {
  it("counts the other side's messages after the reader's mark, on both sides", async () => {
    const s = await setup();
    const at = (m: number) => new Date(NOW.getTime() + m * MIN);
    await postMessage(s.viewer, s.order.code, { body: "1" }, [], at(0));
    await postMessage(s.viewer, s.order.code, { body: "2" }, [], at(1));

    expect(await unreadByOrder(s.owner.id, [s.order.id])).toEqual(new Map([[s.order.id, 2]]));
    expect(await unreadTotal(s.owner.id, { bakeryId: s.baker.bakeryId! })).toBe(2);
    // Your own messages are never unread.
    expect(await unreadByOrder(s.customer.id, [s.order.id])).toEqual(new Map());
    expect(await unreadTotal(s.customer.id, { customerId: s.customer.id })).toBe(0);

    await readThread(s.order, s.owner.id, at(2));
    expect(await unreadTotal(s.owner.id, { bakeryId: s.baker.bakeryId! })).toBe(0);

    // Replying marks the thread read for the тогооч too; the customer now has one unread.
    await postMessage(s.viewer, s.order.code, { body: "3" }, [], at(3));
    await postMessage(s.baker, s.order.code, { body: "Болно" }, [], at(4));
    expect(await unreadTotal(s.owner.id, { bakeryId: s.baker.bakeryId! })).toBe(0);
    expect(await unreadByOrder(s.customer.id, [s.order.id])).toEqual(new Map([[s.order.id, 1]]));

    // An older render cannot move the mark back.
    await readThread(s.order, s.customer.id, at(5));
    await readThread(s.order, s.customer.id, at(0));
    expect(await unreadTotal(s.customer.id, { customerId: s.customer.id })).toBe(0);
  });
});

describe("order lists", () => {
  it("show each side its unread count", async () => {
    const { listCustomerOrders } = await import("./queries");
    const { listBakeryOrders } = await import("./baker");
    const s = await setup();
    await postMessage(s.baker, s.order.code, { body: "Сайн байна уу" }, [], NOW);
    await postMessage(s.baker, s.order.code, { body: "Зураг илгээнэ үү" }, [], new Date(NOW.getTime() + MIN));
    await postMessage(s.viewer, s.order.code, { body: "За" }, [], new Date(NOW.getTime() - MIN)); // before the тогооч's

    expect((await listCustomerOrders(s.customer.id, NOW))[0].unread).toBe(2);
    expect((await listBakeryOrders(s.baker.bakeryId!, "new", NOW, s.owner.id))[0].unread).toBe(0);
  });
});
