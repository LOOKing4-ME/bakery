import { z } from "zod";
import { db } from "@/lib/db";
import type { DbClient } from "@/lib/db-client";
import { formatMnt } from "@/lib/money";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { BANKS } from "../identity/legal";
import { getBakeryPayoutAccount } from "../identity/payout-account";
import { notifyBakeryOwner } from "../notifications/notify";
import { type Balance, type OrderState, bakeryBalance } from "./ledger";

// Payouts (SPEC-payments.md). V1: an admin transfers by hand at the bank and records it here. The full account number
// is shown only through revealPayoutAccount, and every reveal is in the audit log.

export type Admin = { id: string; label: string };

async function balanceOf(bakeryId: string, now: Date, client: DbClient = db): Promise<Balance> {
  const entries = await client.ledgerEntry.findMany({ where: { bakeryId }, select: { orderId: true, type: true, amount: true } });
  const ids = [...new Set(entries.map((e) => e.orderId).filter((id): id is string => id !== null))];
  const orders = await client.order.findMany({
    where: { id: { in: ids } },
    select: { id: true, status: true, handedOverAt: true, dispute: { select: { status: true } } },
  });
  return bakeryBalance(
    entries,
    new Map<string, OrderState>(orders.map((o) => [o.id, { status: o.status, handedOverAt: o.handedOverAt, disputed: o.dispute?.status === "open" }])),
    now,
  );
}

export interface PayoutRow {
  bakeryId: string;
  name: string;
  slug: string;
  bank: string | null;
  accountLast4: string | null;
  bankVerified: boolean;
  payable: number;
  held: number;
}

/** Bakeries the platform holds money for, most payable first. Accounts are masked. */
export async function payoutQueue(now: Date = new Date()): Promise<PayoutRow[]> {
  const owed = await db.ledgerEntry.groupBy({ by: ["bakeryId"], _sum: { amount: true } });
  const ids = owed.filter((g) => (g._sum.amount ?? 0) > 0).map((g) => g.bakeryId);
  const bakeries = await db.bakery.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, slug: true, bank: true, accountLast4: true, bankVerified: true },
  });
  const rows = await Promise.all(
    bakeries.map(async (b) => {
      const balance = await balanceOf(b.id, now);
      return {
        bakeryId: b.id,
        name: b.name,
        slug: b.slug,
        bank: b.bank ? BANKS[b.bank] : null,
        accountLast4: b.accountLast4,
        bankVerified: b.bankVerified,
        payable: balance.payable,
        held: balance.held,
      };
    }),
  );
  return rows.filter((r) => r.payable > 0 || r.held > 0).sort((a, b) => b.payable - a.payable || a.name.localeCompare(b.name));
}

/** The full account number, for the admin making the transfer. Every call is in the audit log. */
export async function revealPayoutAccount(
  admin: Admin,
  bakeryId: string,
): Promise<Result<{ bank: string; accountNumber: string; holderName: string }, "NOT_FOUND">> {
  const account = await getBakeryPayoutAccount(bakeryId);
  if (!account) return err("NOT_FOUND");
  await db.adminAction.create({ data: { adminId: admin.id, adminLabel: admin.label, bakeryId, action: "reveal_payout_account" } });
  return ok({ bank: BANKS[account.bank], accountNumber: account.accountNumber, holderName: account.holderName });
}

export type PayoutError = "NOT_FOUND" | "INVALID_INPUT" | "BANK_NOT_VERIFIED" | "MORE_THAN_PAYABLE" | "DUPLICATE_REFERENCE";

const payoutInput = z.object({
  amount: z.string().trim().regex(/^\d{1,9}$/).transform(Number).refine((n) => n > 0),
  bankRef: z.string().trim().min(3).max(64),
});

/**
 * Records a transfer the admin made at the bank. Never more than is payable now, only to a verified account, and a bank
 * reference only once per bakery. One per bakery at a time (lock), so two admins cannot pay out the same money twice.
 */
export async function recordPayout(
  admin: Admin,
  bakeryId: string,
  input: unknown,
  now: Date = new Date(),
): Promise<Result<{ payoutId: string }, PayoutError>> {
  const parsed = payoutInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { amount, bankRef } = parsed.data;

  const result = await db.$transaction(async (tx): Promise<Result<{ payoutId: string }, PayoutError>> => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout:${bakeryId}`}))`;
    const bakery = await tx.bakery.findUnique({ where: { id: bakeryId }, select: { bankVerified: true } });
    if (!bakery) return err("NOT_FOUND");
    if (!bakery.bankVerified) return err("BANK_NOT_VERIFIED");
    if (await tx.payout.findFirst({ where: { bakeryId, bankRef }, select: { id: true } })) return err("DUPLICATE_REFERENCE");
    if (amount > (await balanceOf(bakeryId, now, tx)).payable) return err("MORE_THAN_PAYABLE");

    const payout = await tx.payout.create({ data: { bakeryId, amount, bankRef, adminId: admin.id, createdAt: now } });
    await tx.ledgerEntry.create({ data: { bakeryId, type: "payout", amount: -amount, payoutId: payout.id, at: now } });
    await tx.adminAction.create({
      data: { adminId: admin.id, adminLabel: admin.label, bakeryId, action: "record_payout", detail: `${amount} ${bankRef}`, createdAt: now },
    });
    return ok({ payoutId: payout.id });
  });
  if (!result.ok) return result;

  await notifyBakeryOwner(bakeryId, `Таны дансанд ${formatMnt(amount)} шилжүүллээ. Гүйлгээний дугаар: ${bankRef}.`, "/dashboard/payouts");
  return result;
}

/** The тогооч's own view: what can be paid out, what is held, the (masked) account and the transfers made. */
export async function bakeryPayouts(bakeryId: string, now: Date = new Date()) {
  const [balance, bakery, payouts] = await Promise.all([
    balanceOf(bakeryId, now),
    db.bakery.findUnique({ where: { id: bakeryId }, select: { bank: true, accountLast4: true, bankVerified: true } }),
    db.payout.findMany({ where: { bakeryId }, orderBy: { createdAt: "desc" }, select: { amount: true, bankRef: true, createdAt: true } }),
  ]);
  return {
    payable: balance.payable,
    held: balance.held,
    account: bakery?.bank ? { bank: BANKS[bakery.bank], accountLast4: bakery.accountLast4, verified: bakery.bankVerified } : null,
    payouts: payouts.map((p) => ({ amount: p.amount, bankRef: p.bankRef, at: p.createdAt })),
  };
}
