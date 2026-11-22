import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { NOTIFICATIONS_PER_PAGE, listNotifications, markAllRead, openNotification, unreadCount } from "./inbox";

beforeEach(resetDatabase);

const NOW = new Date("2026-11-22T02:00:00Z");
const at = (min: number) => new Date(NOW.getTime() + min * 60_000);

describe("inbox", () => {
  it("lists only the user's own notifications, newest first, and counts the unread", async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    await db.notification.createMany({
      data: [
        { userId: user.id, text: "1", href: "/orders/A", createdAt: at(0) },
        { userId: user.id, text: "2", href: "/orders/B", createdAt: at(1), readAt: at(2) },
        { userId: user.id, text: "3", href: "/orders/C", createdAt: at(3) },
        { userId: other.id, text: "бусдынх", href: "/", createdAt: at(4) },
      ],
    });
    const page = await listNotifications(user.id);
    expect(page.items.map((n) => [n.text, n.read])).toEqual([
      ["3", false],
      ["2", true],
      ["1", false],
    ]);
    expect(page).toMatchObject({ page: 1, pages: 1 });
    expect(await unreadCount(user.id)).toBe(2);
    expect(await unreadCount(other.id)).toBe(1);
  });

  it("pages by 30", async () => {
    const { user } = await createUser();
    await db.notification.createMany({
      data: Array.from({ length: NOTIFICATIONS_PER_PAGE + 5 }, (_, i) => ({ userId: user.id, text: `#${i}`, href: "/", createdAt: at(i) })),
    });
    expect(NOTIFICATIONS_PER_PAGE).toBe(30);
    const second = await listNotifications(user.id, 2);
    expect(second).toMatchObject({ page: 2, pages: 2 });
    expect(second.items.map((n) => n.text)).toEqual(["#4", "#3", "#2", "#1", "#0"]);
    expect((await listNotifications(user.id, 99)).page).toBe(2);
    expect((await listNotifications(user.id, -1)).page).toBe(1);
  });

  it("opens a notification: marks it read once and gives its link; others get null", async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    const n = await db.notification.create({ data: { userId: user.id, text: "x", href: "/orders/K7Q2-M9XD" } });
    expect(await openNotification(other.id, n.id, at(1))).toBeNull();
    expect(await openNotification(user.id, "nope", at(1))).toBeNull();
    expect(await openNotification(user.id, n.id, at(1))).toBe("/orders/K7Q2-M9XD");
    expect(await openNotification(user.id, n.id, at(5))).toBe("/orders/K7Q2-M9XD");
    expect((await db.notification.findUniqueOrThrow({ where: { id: n.id } })).readAt).toEqual(at(1));
  });

  it("never sends anyone off the site, even from an old row", async () => {
    const { user } = await createUser();
    const n = await db.notification.create({ data: { userId: user.id, text: "x", href: "//evil.example" } });
    expect(await openNotification(user.id, n.id, NOW)).toBe("/");
  });

  it("marks everything read for one user only", async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    await db.notification.createMany({
      data: [
        { userId: user.id, text: "1", href: "/" },
        { userId: user.id, text: "2", href: "/" },
        { userId: other.id, text: "3", href: "/" },
      ],
    });
    expect(await markAllRead(user.id, NOW)).toBe(2);
    expect(await unreadCount(user.id)).toBe(0);
    expect(await unreadCount(other.id)).toBe(1);
  });
});
