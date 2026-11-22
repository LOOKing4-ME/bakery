import { db } from "@/lib/db";
import { safeHref } from "./href";

export const NOTIFICATIONS_PER_PAGE = 30;

export interface NotificationItem {
  id: string;
  text: string;
  href: string;
  read: boolean;
  createdAt: Date;
}

/** The user's notifications, newest first, 30 per page (page is clamped to what exists). */
export async function listNotifications(
  userId: string,
  page = 1,
): Promise<{ items: NotificationItem[]; page: number; pages: number }> {
  const total = await db.notification.count({ where: { userId } });
  const pages = Math.max(1, Math.ceil(total / NOTIFICATIONS_PER_PAGE));
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), pages);
  const rows = await db.notification.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (current - 1) * NOTIFICATIONS_PER_PAGE,
    take: NOTIFICATIONS_PER_PAGE,
  });
  return {
    items: rows.map((r) => ({ id: r.id, text: r.text, href: safeHref(r.href), read: r.readAt !== null, createdAt: r.createdAt })),
    page: current,
    pages,
  };
}

export const unreadCount = (userId: string) => db.notification.count({ where: { userId, readAt: null } });

/** Marks the user's own notification read (first time only) and gives the path to go to; null for anyone else's. */
export async function openNotification(userId: string, id: string, now: Date = new Date()): Promise<string | null> {
  const n = await db.notification.findFirst({ where: { id, userId }, select: { href: true } });
  if (!n) return null;
  await db.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: now } });
  return safeHref(n.href);
}

/** "Бүгдийг уншсан". Returns how many were unread. */
export async function markAllRead(userId: string, now: Date = new Date()): Promise<number> {
  const { count } = await db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: now } });
  return count;
}
