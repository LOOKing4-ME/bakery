import type { OrderKind, OrderStatus } from "@prisma/client";
import { CLOSED_STATUSES } from "./state";

// How an order reads on the customer's screens: how far it is and what is theirs to do next. Display only;
// what is allowed is decided by state.ts and the actions.

const CUSTOM_STEPS = ["Хүсэлт", "Үнэ", "Урьдчилгаа", "Хийж байна", "Бэлэн", "Авсан"] as const;
// Ready-made products are paid in full at once, so their second step is the payment, not a deposit.
const PRODUCT_STEPS = ["Захиалга", "Төлбөр", "Хийж байна", "Бэлэн", "Авсан"] as const;

const CUSTOM_AT: Partial<Record<OrderStatus, number>> = {
  requested: 0,
  quoted: 1,
  awaiting_deposit: 2,
  in_progress: 3,
  awaiting_balance: 4,
  ready: 4,
  handed_over: 5,
};

/** The steps of an order and the one it is at; null once it ended without being handed over. */
export function orderProgress(status: OrderStatus, kind: OrderKind): { steps: readonly string[]; at: number } | null {
  const at = CUSTOM_AT[status];
  if (at === undefined) return null;
  // A product order has no quote step.
  return kind === "custom" ? { steps: CUSTOM_STEPS, at } : { steps: PRODUCT_STEPS, at: Math.max(0, at - 1) };
}

export type CustomerAction = "accept" | "pay_deposit" | "pay_balance" | "review";

/** The one thing the customer can do next; null while it is the тогооч's turn or nothing is left. */
export function customerAction(status: OrderStatus, reviewed: boolean): CustomerAction | null {
  if (status === "quoted") return "accept";
  if (status === "awaiting_deposit") return "pay_deposit";
  if (status === "awaiting_balance") return "pay_balance";
  if (status === "handed_over" && !reviewed) return "review";
  return null;
}

export const isDone = (status: OrderStatus) => CLOSED_STATUSES.includes(status);

/** Orders still going on, those waiting for the customer first; the given order is kept otherwise. */
export const activeFirst = <T extends { status: OrderStatus }>(orders: T[]): T[] => {
  const active = orders.filter((o) => !isDone(o.status));
  const waiting = (o: T) => customerAction(o.status, true) !== null;
  return [...active.filter(waiting), ...active.filter((o) => !waiting(o))];
};

/** Status badge classes: strong when it is this reader's turn, quiet when it is over. */
export function statusTone(status: OrderStatus, audience: "customer" | "baker"): string {
  const theirTurn = audience === "customer" ? customerAction(status, true) !== null : status === "requested";
  if (theirTurn) return "bg-brand text-on-brand";
  if (status === "handed_over" || status === "ready") return "bg-success-soft text-success";
  return isDone(status) ? "bg-field text-muted" : "bg-tint text-brand";
}
