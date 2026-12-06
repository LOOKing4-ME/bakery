import { z } from "zod";
import { db } from "@/lib/db";
import type { DbClient } from "@/lib/db-client";
import { type Result, err, ok } from "@/lib/result";
import { isProfileComplete } from "./bakery-profile";

export type SuspendError = "NOT_FOUND" | "INVALID_REASON" | "INVALID_STATE";

const reasonSchema = z.string().trim().min(5).max(500);

/** Takes a pending or approved bakery off the public site, with a reason the owner will see. */
export async function suspendBakery(
  slug: string,
  reason: unknown,
  tx: DbClient = db,
): Promise<Result<{ bakeryId: string; reason: string }, SuspendError>> {
  const parsed = reasonSchema.safeParse(reason);
  if (!parsed.success) return err("INVALID_REASON");
  const b = await tx.bakery.findUnique({ where: { slug }, select: { id: true, status: true } });
  if (!b) return err("NOT_FOUND");
  if (b.status !== "approved" && b.status !== "pending") return err("INVALID_STATE");

  const { count } = await tx.bakery.updateMany({
    where: { id: b.id, status: b.status },
    data: { status: "suspended", suspendedReason: parsed.data },
  });
  if (count !== 1) return err("INVALID_STATE");
  return ok({ bakeryId: b.id, reason: parsed.data });
}

/**
 * Lifts a suspension. A bakery with a complete profile goes straight back to approved;
 * otherwise it returns to pending review.
 */
export async function unsuspendBakery(
  slug: string,
  tx: DbClient = db,
): Promise<Result<{ bakeryId: string; status: "approved" | "pending" }, Exclude<SuspendError, "INVALID_REASON">>> {
  const b = await tx.bakery.findUnique({ where: { slug } });
  if (!b) return err("NOT_FOUND");
  if (b.status !== "suspended") return err("INVALID_STATE");
  const status = isProfileComplete(b) ? "approved" : "pending";
  const { count } = await tx.bakery.updateMany({
    where: { id: b.id, status: "suspended" },
    data: { status, suspendedReason: null },
  });
  if (count !== 1) return err("INVALID_STATE");
  return ok({ bakeryId: b.id, status });
}
