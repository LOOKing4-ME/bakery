import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { memorySms } from "@/lib/sms";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { NOTIFICATION_TEXT_MAX, notifyBakeryOpened, notifyBakeryOwner, notifyBakerySuspended, notifyUser } from "./notify";

beforeEach(async () => {
  await resetDatabase();
  memorySms.clear();
});

async function bakery() {
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: "Мэдэгдэл", slug: "nt-shop", phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  return { owner, bakeryId: b.value.id };
}

describe("notify", () => {
  it("writes an in-app notification for a user, never an SMS", async () => {
    const { user } = await createUser();
    expect(await notifyUser(user.id, "Үнийн санал ирлээ", "/orders/K7Q2-M9XD")).toBe(true);
    expect(await db.notification.findMany()).toEqual([
      expect.objectContaining({ userId: user.id, text: "Үнийн санал ирлээ", href: "/orders/K7Q2-M9XD", readAt: null }),
    ]);
    expect(memorySms.sent).toEqual([]);
  });

  it("reaches a bakery through its owner, with the bakery's own notices", async () => {
    const s = await bakery();
    expect(await notifyBakeryOwner(s.bakeryId, "Шинэ захиалга", "/dashboard/orders/K7Q2-M9XD")).toBe(true);
    expect(await notifyBakeryOpened(s.bakeryId)).toBe(true);
    expect(await notifyBakerySuspended(s.bakeryId, "Лого зохисгүй")).toBe(true);
    const rows = await db.notification.findMany({ where: { userId: s.owner.id }, orderBy: { createdAt: "asc" } });
    expect(rows.map((r) => [r.text, r.href])).toEqual([
      ["Шинэ захиалга", "/dashboard/orders/K7Q2-M9XD"],
      ['Таны "Мэдэгдэл" дэлгүүр нээгдлээ. Үйлчлүүлэгчид одоо таны хуудсыг харах боломжтой.', "/dashboard"],
      ['Таны "Мэдэгдэл" дэлгүүр түр хаагдлаа. Шалтгаан: Лого зохисгүй', "/dashboard"],
    ]);
    expect(memorySms.sent).toEqual([]);
  });

  it("cuts long texts, keeps links on this site, and says false for nobody", async () => {
    const { user } = await createUser();
    await notifyUser(user.id, "я".repeat(NOTIFICATION_TEXT_MAX + 50), "https://evil.example");
    const row = await db.notification.findFirstOrThrow();
    expect(row.text).toHaveLength(NOTIFICATION_TEXT_MAX);
    expect(row.text.endsWith("…")).toBe(true);
    expect(row.href).toBe("/");
    expect(await notifyUser("nobody", "x", "/")).toBe(false);
    expect(await notifyBakeryOwner("nobody", "x", "/")).toBe(false);
  });

  it("never throws: a failed write is logged and the caller carries on", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const spy = vi.spyOn(db.notification, "create").mockRejectedValueOnce(new Error("db down"));
    const { user } = await createUser();
    expect(await notifyUser(user.id, "x", "/")).toBe(false);
    expect(log).toHaveBeenCalled();
    spy.mockRestore();
    log.mockRestore();
  });
});
