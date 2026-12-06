import type { EventType, PortfolioItem } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { type UploadError, processUpload } from "@/lib/images/process";
import { imageStore } from "@/lib/images/store";
import { type Result, err, ok } from "@/lib/result";
import { forgetHidden, hiddenKeys } from "./moderation";
import { EVENT_TYPE_CODES } from "./labels";

export const PORTFOLIO_LIMIT = 30;

export type PortfolioError = "INVALID_INPUT" | "NOT_FOUND" | "LIMIT_REACHED" | UploadError;

const metaInput = z.object({
  eventType: z.enum(EVENT_TYPE_CODES as [EventType, ...EventType[]]),
  caption: z.string().trim().max(200).default(""),
  sizeLabel: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((v) => v || null),
  approxPrice: z
    .union([z.literal(""), z.coerce.number().int().min(0).max(10_000_000)])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
});

/** Newest first; optionally only one event type. */
/** Newest first; optionally one event type. `visibleOnly` (public pages) skips photos an admin hid. */
export async function listPortfolio(
  bakeryId: string,
  eventType?: EventType,
  opts: { visibleOnly?: boolean } = {},
): Promise<PortfolioItem[]> {
  const hidden = opts.visibleOnly ? [...(await hiddenKeys(bakeryId))] : [];
  return db.portfolioItem.findMany({
    where: { bakeryId, imageKey: { notIn: hidden }, ...(eventType ? { eventType } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

/** Event types that have at least one visible photo, for the public filter. */
export async function portfolioEventTypes(bakeryId: string): Promise<EventType[]> {
  const hidden = [...(await hiddenKeys(bakeryId))];
  const rows = await db.portfolioItem.groupBy({ by: ["eventType"], where: { bakeryId, imageKey: { notIn: hidden } } });
  return EVENT_TYPE_CODES.filter((e) => rows.some((r) => r.eventType === e));
}

export async function addPortfolioItem(
  bakeryId: string,
  bytes: Uint8Array,
  meta: unknown,
): Promise<Result<PortfolioItem, PortfolioError>> {
  const parsed = metaInput.safeParse(meta);
  if (!parsed.success) return err("INVALID_INPUT");
  if ((await db.portfolioItem.count({ where: { bakeryId } })) >= PORTFOLIO_LIMIT) return err("LIMIT_REACHED");

  const processed = await processUpload(bytes);
  if (!processed.ok) return processed;

  const store = imageStore();
  const imageKey = await store.put(processed.value.bytes);
  try {
    return ok(await db.portfolioItem.create({ data: { bakeryId, imageKey, ...parsed.data } }));
  } catch (e) {
    await store.delete(imageKey);
    throw e;
  }
}

export async function updatePortfolioItem(bakeryId: string, id: string, meta: unknown): Promise<Result<void, PortfolioError>> {
  const parsed = metaInput.safeParse(meta);
  if (!parsed.success) return err("INVALID_INPUT");
  const { count } = await db.portfolioItem.updateMany({ where: { id, bakeryId }, data: parsed.data });
  return count === 1 ? ok(undefined) : err("NOT_FOUND");
}

/** Removes the photo and its file. */
export async function deletePortfolioItem(bakeryId: string, id: string): Promise<Result<void, PortfolioError>> {
  const item = await db.portfolioItem.findFirst({ where: { id, bakeryId }, select: { imageKey: true } });
  if (!item) return err("NOT_FOUND");
  await db.portfolioItem.delete({ where: { id } });
  await Promise.all([imageStore().delete(item.imageKey), forgetHidden([item.imageKey])]);
  return ok(undefined);
}
