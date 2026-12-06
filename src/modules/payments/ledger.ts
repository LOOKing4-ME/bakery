import type { LedgerType, OrderStatus } from "@prisma/client";

/** Hours after handover before the money can go to the тогооч (time for the customer to raise a problem). */
export const PAYOUT_HOLD_HOURS = 48;

const SIGN: Record<LedgerType, 1 | -1 | 0> = { deposit: 1, balance: 1, refund: -1, payout: -1, forfeit: 0 };

/** The signed ledger amount for a positive whole-tögrög sum. The database checks the same signs. */
export function signed(type: LedgerType, amount: number): number {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("ledger amounts are positive whole tögrög");
  return SIGN[type] * amount || 0; // forfeit: 0, never -0
}

export interface Entry {
  orderId: string | null;
  type: LedgerType;
  amount: number;
}

export interface OrderState {
  status: OrderStatus;
  handedOverAt: Date | null;
  /** An open dispute (platform-admin) holds the order's money until an admin decides. */
  disputed?: boolean;
}

export interface Balance {
  /** Everything the platform holds for the bakery. */
  total: number;
  /** What may be paid out now. */
  payable: number;
  /** Still waiting (order not handed over, or within the 48-hour hold). */
  held: number;
}

/**
 * Pure: what the bakery is owed. An order's money becomes payable 48 hours after handover, or at once when the order
 * was cancelled (what is left is a kept deposit; a тогооч cancel nets to zero). Payouts always count against it.
 */
export function bakeryBalance(entries: readonly Entry[], orders: ReadonlyMap<string, OrderState>, now: Date): Balance {
  const releasedAt = now.getTime() - PAYOUT_HOLD_HOURS * 3_600_000;
  const released = (orderId: string) => {
    const o = orders.get(orderId);
    if (!o || o.disputed) return false;
    if (o.status === "cancelled") return true;
    return o.status === "handed_over" && o.handedOverAt !== null && o.handedOverAt.getTime() <= releasedAt;
  };
  let total = 0;
  let payable = 0;
  for (const e of entries) {
    total += e.amount;
    if (e.orderId === null || released(e.orderId)) payable += e.amount;
  }
  return { total, payable, held: total - payable };
}
