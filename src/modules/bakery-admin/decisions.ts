import type { AdminActionType } from "@prisma/client";
import { db } from "@/lib/db";
import type { DbClient } from "@/lib/db-client";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests and the CLI, outside Next.
import { type ApproveError, approveBakery, reviewBakery } from "@/modules/identity/approve";
import { notifyBakeryOpened, notifyBakerySuspended } from "@/modules/notifications/notify";
import { type SuspendError, suspendBakery, unsuspendBakery } from "@/modules/identity/suspension";
import { type FeatureError, addFeatured, moveFeatured, removeFeatured } from "@/modules/storefront/featured";
import { setImageHidden } from "@/modules/storefront/moderation";
import { setReviewHidden } from "@/modules/reviews/review";

// Every admin decision runs in one transaction with its audit row: both are written or neither is.
// The owner's notification is written only after the transaction has committed.

export type Admin = { id: string; label: string };

async function record(
  tx: DbClient,
  admin: Admin,
  bakeryId: string,
  action: AdminActionType,
  extra: { reason?: string; detail?: string } = {},
) {
  await tx.adminAction.create({ data: { adminId: admin.id, adminLabel: admin.label, bakeryId, action, ...extra } });
}

/** Opens a pending bakery, or re-verifies the bank details of an approved one. */
export async function adminApprove(
  admin: Admin,
  slug: string,
  reviewedVersion: Date,
): Promise<Result<{ opened: boolean }, ApproveError>> {
  const result = await db.$transaction(async (tx) => {
    const r = await approveBakery(slug, reviewedVersion, tx);
    if (r.ok) await record(tx, admin, r.value.bakeryId, r.value.opened ? "approve" : "reverify_bank");
    return r;
  });
  if (!result.ok) return result;
  if (result.value.opened) await notifyBakeryOpened(result.value.bakeryId);
  return ok({ opened: result.value.opened });
}

export async function adminSuspend(admin: Admin, slug: string, reason: unknown): Promise<Result<void, SuspendError>> {
  const result = await db.$transaction(async (tx) => {
    const r = await suspendBakery(slug, reason, tx);
    if (r.ok) await record(tx, admin, r.value.bakeryId, "suspend", { reason: r.value.reason });
    return r;
  });
  if (!result.ok) return result;
  await notifyBakerySuspended(result.value.bakeryId, result.value.reason);
  return ok(undefined);
}

export async function adminUnsuspend(
  admin: Admin,
  slug: string,
): Promise<Result<{ status: "approved" | "pending" }, Exclude<SuspendError, "INVALID_REASON">>> {
  const result = await db.$transaction(async (tx) => {
    const r = await unsuspendBakery(slug, tx);
    if (r.ok) await record(tx, admin, r.value.bakeryId, "unsuspend");
    return r;
  });
  if (!result.ok) return result;
  if (result.value.status === "approved") await notifyBakeryOpened(result.value.bakeryId);
  return ok({ status: result.value.status });
}

export async function adminSetImageHidden(
  admin: Admin,
  slug: string,
  key: string,
  hidden: boolean,
): Promise<Result<{ changed: boolean }, "NOT_FOUND">> {
  const review = await reviewBakery(slug);
  if (!review.ok) return err("NOT_FOUND");
  const bakeryId = review.value.id;
  return db.$transaction(async (tx) => {
    const r = await setImageHidden(bakeryId, key, hidden, tx);
    // A no-op (already in that state) is not a decision, so it is not logged.
    if (r.ok && r.value.changed) await record(tx, admin, bakeryId, hidden ? "hide_image" : "unhide_image", { detail: key });
    return r;
  });
}

/** Hides or shows one review on the bakery's public page, with its audit row in the same transaction. */
export async function adminSetReviewHidden(
  admin: Admin,
  slug: string,
  reviewId: string,
  hidden: boolean,
): Promise<Result<{ changed: boolean }, "NOT_FOUND">> {
  const review = await reviewBakery(slug);
  if (!review.ok) return err("NOT_FOUND");
  const bakeryId = review.value.id;
  return db.$transaction(async (tx) => {
    const r = await setReviewHidden(bakeryId, reviewId, hidden, tx);
    if (r.ok && r.value.changed) await record(tx, admin, bakeryId, hidden ? "hide_review" : "unhide_review", { detail: reviewId });
    return r;
  });
}

// The home page's "Санал болгож буй" (SPEC-design-v2.md). Serializable, so two admins adding at once cannot pass 8.

export function adminFeature(admin: Admin, bakeryId: string): Promise<Result<{ position: number }, FeatureError>> {
  return db.$transaction(
    async (tx) => {
      const r = await addFeatured(tx, bakeryId, admin.id);
      if (r.ok) await record(tx, admin, bakeryId, "feature_add", { detail: String(r.value.position + 1) });
      return r;
    },
    { isolationLevel: "Serializable" },
  );
}

export function adminUnfeature(admin: Admin, bakeryId: string): Promise<Result<void, FeatureError>> {
  return db.$transaction(
    async (tx) => {
      const r = await removeFeatured(tx, bakeryId);
      if (r.ok) await record(tx, admin, bakeryId, "feature_remove");
      return r;
    },
    { isolationLevel: "Serializable" },
  );
}

export function adminMoveFeatured(admin: Admin, bakeryId: string, by: -1 | 1): Promise<Result<{ position: number }, FeatureError>> {
  return db.$transaction(
    async (tx) => {
      const r = await moveFeatured(tx, bakeryId, by);
      if (r.ok) await record(tx, admin, bakeryId, "feature_move", { detail: String(r.value.position + 1) });
      return r;
    },
    { isolationLevel: "Serializable" },
  );
}

/** A bakery's admin history, newest first. */
export function listActions(bakeryId: string) {
  return db.adminAction.findMany({
    where: { bakeryId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, action: true, adminLabel: true, reason: true, detail: true, createdAt: true },
  });
}
