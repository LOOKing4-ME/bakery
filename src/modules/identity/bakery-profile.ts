import type { Bakery } from "@prisma/client";
import { z } from "zod";
import { decrypt, encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { type Result, err, ok } from "@/lib/result";
import { BANKS, type BankCode, checkAccountNumber, checkRegisterNo } from "./legal";

export type SaveProfileError =
  | "NO_BAKERY"
  | "INVALID_INPUT"
  | "INVALID_REGISTER_NO"
  | "INVALID_ACCOUNT"
  | "ACCOUNT_REQUIRED";

const profileInput = z.object({
  address: z.string().trim().min(5).max(300),
  legalType: z.enum(["individual", "llc"]),
  registerNo: z.string(),
  bank: z.enum(Object.keys(BANKS) as [BankCode, ...BankCode[]]),
  // Empty means "keep the stored account" (the form never shows the stored number).
  accountNumber: z.string().default(""),
  accountHolder: z.string().trim().min(1).max(120),
});

/** Every profile field is filled in, so the bakery can be reviewed. */
export function isProfileComplete(b: Bakery): boolean {
  return Boolean(
    b.address && b.legalType && b.registerNo && b.bank && b.accountNoEnc && b.accountLast4 && b.accountHolder,
  );
}

/**
 * Step 2 of opening a bakery: address, legal and payout details.
 * A complete draft moves to `pending`. Any change to bank, account or holder resets `bankVerified`.
 */
export async function saveBakeryProfile(userId: string, input: unknown): Promise<Result<Bakery, SaveProfileError>> {
  const bakery = await db.bakery.findUnique({ where: { ownerId: userId } });
  if (!bakery) return err("NO_BAKERY");

  const parsed = profileInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const data = parsed.data;

  const registerNo = checkRegisterNo(data.legalType, data.registerNo);
  if (!registerNo) return err("INVALID_REGISTER_NO");

  let account: { value: string; last4: string } | null = null;
  if (data.accountNumber.trim()) {
    account = checkAccountNumber(data.accountNumber);
    if (!account) return err("INVALID_ACCOUNT");
  } else if (!bakery.accountNoEnc) {
    return err("ACCOUNT_REQUIRED");
  }

  const accountChanged = account !== null && (!bakery.accountNoEnc || decrypt(bakery.accountNoEnc) !== account.value);
  const bankDetailsChanged = accountChanged || bakery.bank !== data.bank || bakery.accountHolder !== data.accountHolder;

  const next = {
    address: data.address,
    legalType: data.legalType,
    registerNo,
    bank: data.bank,
    accountHolder: data.accountHolder,
    ...(accountChanged ? { accountNoEnc: encrypt(account!.value), accountLast4: account!.last4 } : {}),
    ...(bankDetailsChanged ? { bankVerified: false } : {}),
  };
  const complete = isProfileComplete({ ...bakery, ...next } as Bakery);

  const updated = await db.bakery.update({
    where: { id: bakery.id },
    data: { ...next, ...(bakery.status === "draft" && complete ? { status: "pending" as const } : {}) },
  });
  return ok(updated);
}
