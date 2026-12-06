import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { type UploadError, processUpload } from "@/lib/images/process";
import { imageStore } from "@/lib/images/store";
import { consumeRateLimit } from "@/lib/rate-limit";
import { type Result, err, ok } from "@/lib/result";
import { type OrderRole, type Viewer, loadOrderFor } from "./access";
import { chatOpen } from "./rules";

export const CHAT_LIMITS = { body: 1000, images: 3, perWindow: 30, windowSec: 600 } as const;

export type ChatError = "NOT_FOUND" | "INVALID_INPUT" | "CHAT_CLOSED" | "TOO_MANY_IMAGES" | "RATE_LIMITED" | UploadError;

const messageInput = z.object({ body: z.string().trim().max(CHAT_LIMITS.body).default("") });

/**
 * A message from one of the order's two participants: text (≤ 1000) and/or photos (≤ 3, private store).
 * Writable while the order is open and for 7 days after it closes. Messages are never edited or deleted,
 * and no notification goes out for them (unread counts only). The sender has read their own message.
 */
export async function postMessage(
  viewer: Viewer,
  code: string,
  input: unknown,
  images: Uint8Array[] = [],
  now: Date = new Date(),
): Promise<Result<{ id: string }, ChatError>> {
  const loaded = await loadOrderFor(viewer, code, now);
  if (!loaded) return err("NOT_FOUND");
  const { order } = loaded;
  const parsed = messageInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { body } = parsed.data;
  if (!body && images.length === 0) return err("INVALID_INPUT");
  if (!chatOpen(order, now)) return err("CHAT_CLOSED");
  if (images.length > CHAT_LIMITS.images) return err("TOO_MANY_IMAGES");

  const processed: Buffer[] = [];
  for (const image of images) {
    const r = await processUpload(image);
    if (!r.ok) return r;
    processed.push(r.value.bytes);
  }
  const limit = await consumeRateLimit(`chat:${viewer.id}`, CHAT_LIMITS.perWindow, CHAT_LIMITS.windowSec, now);
  if (!limit.allowed) return err("RATE_LIMITED");

  const store = imageStore("private");
  const imageKeys = await Promise.all(processed.map((bytes) => store.put(bytes)));
  try {
    const message = await db.$transaction(async (tx) => {
      const m = await tx.orderMessage.create({ data: { orderId: order.id, senderId: viewer.id, body, imageKeys, createdAt: now } });
      await markReadIn(tx, order.id, viewer.id, now);
      return m;
    });
    return ok({ id: message.id });
  } catch (e) {
    await Promise.all(imageKeys.map((k) => store.delete(k)));
    throw e;
  }
}

export type ChatMessage = {
  id: string;
  body: string;
  imageKeys: string[];
  createdAt: Date;
  /** Who wrote it, from the reader's side. */
  from: "me" | OrderRole;
  senderName: string;
};

/**
 * The thread of an order the viewer takes part in (the caller has checked that with loadOrderFor),
 * oldest first, and marks it read up to `now`.
 */
export async function readThread(
  order: { id: string; customerId: string },
  viewerId: string,
  now: Date = new Date(),
): Promise<ChatMessage[]> {
  const messages = await db.orderMessage.findMany({
    where: { orderId: order.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 500,
    include: { sender: { select: { name: true } } },
  });
  await markReadIn(db, order.id, viewerId, now);
  return messages.map((m) => ({
    id: m.id,
    body: m.body,
    imageKeys: m.imageKeys,
    createdAt: m.createdAt,
    from: m.senderId === viewerId ? "me" : m.senderId === order.customerId ? "customer" : "baker",
    senderName: m.sender.name,
  }));
}

/** Moves the reader's mark forward (never back, so an older render cannot undo a newer one). */
async function markReadIn(client: Prisma.TransactionClient | typeof db, orderId: string, userId: string, at: Date) {
  await client.$executeRaw`
    INSERT INTO "OrderRead" ("orderId", "userId", "lastReadAt") VALUES (${orderId}, ${userId}, ${at})
    ON CONFLICT ("orderId", "userId") DO UPDATE SET "lastReadAt" = GREATEST("OrderRead"."lastReadAt", EXCLUDED."lastReadAt")`;
}

/** Unread messages per order id for this user: the other side's messages after their read mark. */
export async function unreadByOrder(userId: string, orderIds: string[]): Promise<Map<string, number>> {
  if (orderIds.length === 0) return new Map();
  const rows = await db.$queryRaw<{ orderId: string; n: bigint }[]>`
    SELECT m."orderId", count(*) AS n
    FROM "OrderMessage" m
    LEFT JOIN "OrderRead" r ON r."orderId" = m."orderId" AND r."userId" = ${userId}
    WHERE m."orderId" IN (${Prisma.join(orderIds)})
      AND m."senderId" <> ${userId}
      AND (r."lastReadAt" IS NULL OR m."createdAt" > r."lastReadAt")
    GROUP BY m."orderId"`;
  return new Map(rows.map((r) => [r.orderId, Number(r.n)]));
}

/** All unread messages for a customer (their orders) or a тогооч (their bakery's orders). */
export async function unreadTotal(userId: string, scope: { customerId: string } | { bakeryId: string }): Promise<number> {
  const where = "customerId" in scope ? Prisma.sql`o."customerId" = ${scope.customerId}` : Prisma.sql`o."bakeryId" = ${scope.bakeryId}`;
  const [row] = await db.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) AS n
    FROM "OrderMessage" m
    JOIN "Order" o ON o."id" = m."orderId"
    LEFT JOIN "OrderRead" r ON r."orderId" = m."orderId" AND r."userId" = ${userId}
    WHERE ${where}
      AND m."senderId" <> ${userId}
      AND (r."lastReadAt" IS NULL OR m."createdAt" > r."lastReadAt")`;
  return Number(row?.n ?? 0);
}
