import { db } from "@/lib/db";

/** In-app notifications sent so far, oldest first, shaped like the SMS outbox they replaced: { to: phone, text, href }. */
export async function notices(): Promise<{ to: string | null; text: string; href: string }[]> {
  const rows = await db.notification.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }], include: { user: { select: { phone: true } } } });
  return rows.map((r) => ({ to: r.user.phone, text: r.text, href: r.href }));
}

export const clearNotices = () => db.notification.deleteMany();
