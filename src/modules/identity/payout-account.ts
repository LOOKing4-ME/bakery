import type { BankCode } from "@prisma/client";
import { decrypt } from "@/lib/crypto";
import { db } from "@/lib/db";

export type PayoutAccount = { bank: BankCode; accountNumber: string; holderName: string; verified: boolean };

/**
 * The decrypted payout account of a bakery, or null if it has none.
 * Spec boundary: only the `payments` module may call this. Never log or display the result.
 */
export async function getBakeryPayoutAccount(bakeryId: string): Promise<PayoutAccount | null> {
  const b = await db.bakery.findUnique({
    where: { id: bakeryId },
    select: { bank: true, accountNoEnc: true, accountHolder: true, bankVerified: true },
  });
  if (!b?.bank || !b.accountNoEnc || !b.accountHolder) return null;
  return {
    bank: b.bank,
    accountNumber: decrypt(b.accountNoEnc),
    holderName: b.accountHolder,
    verified: b.bankVerified,
  };
}
