import type { BakeryStatus } from "@prisma/client";
import { db } from "@/lib/db";
import type { DbClient } from "@/lib/db-client";
import { type Result, err, ok } from "@/lib/result";
import { isProfileComplete } from "./bakery-profile";

export type BakeryReview = {
  id: string;
  slug: string;
  name: string;
  status: BakeryStatus;
  ownerPhone: string | null;
  address: string | null;
  legalType: string | null;
  registerNo: string | null;
  bank: string | null;
  accountMasked: string | null;
  accountHolder: string | null;
  bankVerified: boolean;
  suspendedReason: string | null;
  complete: boolean;
  /** Pass back to approveBakery so edits made after this review are not approved unseen. */
  reviewedVersion: Date;
};

/** What an admin compares before approving: register number, legal form and account holder. */
export async function reviewBakery(slug: string): Promise<Result<BakeryReview, "NOT_FOUND">> {
  const b = await db.bakery.findUnique({ where: { slug }, include: { owner: { select: { phone: true } } } });
  if (!b) return err("NOT_FOUND");
  return ok({
    id: b.id,
    slug: b.slug,
    name: b.name,
    status: b.status,
    ownerPhone: b.owner.phone,
    address: b.address,
    legalType: b.legalType,
    registerNo: b.registerNo,
    bank: b.bank,
    accountMasked: b.accountLast4 ? `•••• ${b.accountLast4}` : null,
    accountHolder: b.accountHolder,
    bankVerified: b.bankVerified,
    suspendedReason: b.suspendedReason,
    complete: isProfileComplete(b),
    reviewedVersion: b.updatedAt,
  });
}

export type ApproveError = "NOT_FOUND" | "INCOMPLETE" | "SUSPENDED" | "ALREADY_APPROVED" | "CHANGED_SINCE_REVIEW";

/**
 * Admin decision after checking the details: opens a pending bakery, or re-verifies the bank details
 * of an approved one. Either way the payout account becomes verified.
 */
export async function approveBakery(
  slug: string,
  reviewedVersion?: Date,
  tx: DbClient = db,
): Promise<Result<{ status: "approved"; bankVerified: true; bakeryId: string; opened: boolean }, ApproveError>> {
  const b = await tx.bakery.findUnique({ where: { slug } });
  if (!b) return err("NOT_FOUND");
  if (b.status === "suspended") return err("SUSPENDED");
  if (!isProfileComplete(b)) return err("INCOMPLETE");
  if (b.status === "approved" && b.bankVerified) return err("ALREADY_APPROVED");

  // Approve exactly the version the admin reviewed: the owner may be editing at the same time.
  const version = reviewedVersion ?? b.updatedAt;
  const updated = await tx.bakery.updateMany({
    where: { id: b.id, updatedAt: version },
    data: { status: "approved", bankVerified: true },
  });
  if (updated.count !== 1) return err("CHANGED_SINCE_REVIEW");
  // `opened`: the shop just became public (worth telling the owner), as opposed to a bank re-check.
  return ok({ status: "approved", bankVerified: true, bakeryId: b.id, opened: b.status !== "approved" });
}
