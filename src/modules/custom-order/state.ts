import type { OrderKind, OrderStatus } from "@prisma/client";
import { err, ok, type Result } from "@/lib/result";
import { DEPOSIT_WINDOW_HOURS } from "./rules";

export type Actor = "customer" | "baker" | "system";
export type Command =
  | "quote"
  | "requote"
  | "accept"
  | "acceptProducts"
  | "decline"
  | "cancel"
  | "expire"
  // payments (SPEC-payments.md)
  | "depositPaid"
  | "markReady"
  | "balancePaid"
  | "handOver"
  | "cancelPaid"
  | "bakerCancel";
export type TransitionError = "INVALID_TRANSITION" | "FORBIDDEN";

/** Before any money: these may still expire or be cancelled for free. */
export const OPEN_STATUSES: readonly OrderStatus[] = ["requested", "quoted", "awaiting_deposit"];
export const isOpen = (status: OrderStatus) => OPEN_STATUSES.includes(status);
/** Paid for and not yet handed over. */
export const PAID_STATUSES: readonly OrderStatus[] = ["in_progress", "awaiting_balance", "ready"];
/** Nothing more happens to the order (sets closedAt; chat stays writable 7 more days). */
export const CLOSED_STATUSES: readonly OrderStatus[] = ["handed_over", "declined", "cancelled", "expired"];

interface Rule {
  kinds: readonly OrderKind[];
  from: readonly OrderStatus[];
  to: OrderStatus;
  actor: Actor;
}

const BOTH = ["custom", "products"] as const;

// The whole state diagram of SPEC-custom-order.md and SPEC-payments.md. Nothing else may change an order's status.
const RULES: Record<Command, Rule> = {
  quote: { kinds: ["custom"], from: ["requested"], to: "quoted", actor: "baker" },
  requote: { kinds: ["custom"], from: ["quoted"], to: "quoted", actor: "baker" },
  accept: { kinds: ["custom"], from: ["quoted"], to: "awaiting_deposit", actor: "customer" },
  acceptProducts: { kinds: ["products"], from: ["requested"], to: "awaiting_deposit", actor: "baker" },
  decline: { kinds: BOTH, from: ["requested", "quoted"], to: "declined", actor: "baker" },
  cancel: { kinds: BOTH, from: OPEN_STATUSES, to: "cancelled", actor: "customer" },
  expire: { kinds: BOTH, from: OPEN_STATUSES, to: "expired", actor: "system" },
  depositPaid: { kinds: BOTH, from: ["awaiting_deposit"], to: "in_progress", actor: "system" },
  // markReady goes to ready instead when no balance is left (100% deposit).
  markReady: { kinds: BOTH, from: ["in_progress"], to: "awaiting_balance", actor: "baker" },
  balancePaid: { kinds: BOTH, from: ["awaiting_balance"], to: "ready", actor: "system" },
  handOver: { kinds: BOTH, from: ["ready"], to: "handed_over", actor: "baker" },
  // After payment the customer may cancel only while it is being made, and loses the deposit.
  cancelPaid: { kinds: BOTH, from: ["in_progress"], to: "cancelled", actor: "customer" },
  // The тогооч may cancel a paid order until handover; everything paid goes back.
  bakerCancel: { kinds: BOTH, from: PAID_STATUSES, to: "cancelled", actor: "baker" },
};

export interface Transition {
  from: OrderStatus;
  to: OrderStatus;
  /** Set when the order enters awaiting_deposit: the customer has 24 hours to pay. */
  depositDueAt?: Date;
  /** The order is finished (sets closedAt). */
  closes: boolean;
}

/**
 * Pure: decides whether `actor` may run `command` on an order in this state. Callers persist the result with
 * `updateMany({ where: { id, status: from } })`, so of two concurrent moves only one wins.
 * `balance` (₮ still to pay) is needed for markReady.
 */
export function transition(
  order: { kind: OrderKind; status: OrderStatus; balance?: number },
  actor: Actor,
  command: Command,
  now: Date,
): Result<Transition, TransitionError> {
  if (!Object.hasOwn(RULES, command)) return err("INVALID_TRANSITION");
  const rule = RULES[command];
  if (order.kind === "products" && order.status === "quoted") return err("INVALID_TRANSITION"); // has no quotes
  if (!rule.kinds.includes(order.kind) || !rule.from.includes(order.status)) return err("INVALID_TRANSITION");
  if (rule.actor !== actor) return err("FORBIDDEN");
  let to = rule.to;
  if (command === "markReady") {
    if (order.balance === undefined || !Number.isInteger(order.balance) || order.balance < 0) return err("INVALID_TRANSITION");
    if (order.balance === 0) to = "ready";
  }
  return ok({
    from: order.status,
    to,
    ...(to === "awaiting_deposit" && { depositDueAt: new Date(now.getTime() + DEPOSIT_WINDOW_HOURS * 3_600_000) }),
    closes: CLOSED_STATUSES.includes(to),
  });
}
