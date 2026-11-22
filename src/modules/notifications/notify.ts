import { db } from "@/lib/db";
import { safeHref } from "./href";

// In-app notices (SPEC-notifications.md). Every notice except OTP goes here instead of SMS. Called after the action
// that caused it is committed; a failed write is logged and never undoes the action.

export const NOTIFICATION_TEXT_MAX = 300;

const clip = (text: string) => (text.length > NOTIFICATION_TEXT_MAX ? `${text.slice(0, NOTIFICATION_TEXT_MAX - 1)}…` : text);

/** A notice for one user. `href` is where tapping it leads (a path on this site). False when nobody got it. */
export async function notifyUser(userId: string, text: string, href: string): Promise<boolean> {
  try {
    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) return false;
    await db.notification.create({ data: { userId, text: clip(text), href: safeHref(href) } });
    return true;
  } catch (e) {
    console.error("[notifications] write failed", { userId, error: e instanceof Error ? e.message : String(e) });
    return false;
  }
}

async function bakery(bakeryId: string) {
  return db.bakery.findUnique({ where: { id: bakeryId }, select: { name: true, ownerId: true } });
}

/** A notice for the owner of a bakery. */
export async function notifyBakeryOwner(bakeryId: string, text: string, href: string): Promise<boolean> {
  const b = await bakery(bakeryId);
  return b ? notifyUser(b.ownerId, text, href) : false;
}

export async function notifyBakeryOpened(bakeryId: string): Promise<boolean> {
  const b = await bakery(bakeryId);
  return b ? notifyUser(b.ownerId, `Таны "${b.name}" дэлгүүр нээгдлээ. Үйлчлүүлэгчид одоо таны хуудсыг харах боломжтой.`, "/dashboard") : false;
}

export async function notifyBakerySuspended(bakeryId: string, reason: string): Promise<boolean> {
  const b = await bakery(bakeryId);
  return b ? notifyUser(b.ownerId, `Таны "${b.name}" дэлгүүр түр хаагдлаа. Шалтгаан: ${reason}`, "/dashboard") : false;
}
