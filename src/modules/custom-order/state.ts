import type { OrderKind, OrderStatus } from "@prisma/client";
import { err, ok, type Result } from "@/lib/result";
import { DEPOSIT_WINDOW_HOURS } from "./rules";

export type Actor = "customer" | "baker" | "system";
export type Command = "quote" | "requote" | "accept" | "acceptProducts" | "decline" | "cancel" | "expire";
export type TransitionError = "INVALID_TRANSITION" | "FORBIDDEN";

export const OPEN_STATUSES: readonly OrderStatus[] = ["requested", "quoted", "awaiting_deposit"];
export const isOpen = (status: OrderStatus) => OPEN_STATUSES.includes(status);

interface Rule {
  kinds: readonly OrderKind[];
  from: readonly OrderStatus[];
  to: OrderStatus;
  actor: Actor;
}

// The whole state diagram of SPEC-custom-order.md. Nothing else may change an order's status.
const RULES: Record<Command, Rule> = {
  quote: { kinds: ["custom"], from: ["requested"], to: "quoted", actor: "baker" },
  requote: { kinds: ["custom"], from: ["quoted"], to: "quoted", actor: "baker" },
  accept: { kinds: ["custom"], from: ["quoted"], to: "awaiting_deposit", actor: "customer" },
  acceptProducts: { kinds: ["products"], from: ["requested"], to: "awaiting_deposit", actor: "baker" },
  decline: { kinds: ["custom", "products"], from: ["requested", "quoted"], to: "declined", actor: "baker" },
  cancel: { kinds: ["custom", "products"], from: OPEN_STATUSES, to: "cancelled", actor: "customer" },
  expire: { kinds: ["custom", "products"], from: OPEN_STATUSES, to: "expired", actor: "system" },
};

export interface Transition {
  from: OrderStatus;
  to: OrderStatus;
  /** Set when the order enters awaiting_deposit: the customer has 24 hours to pay. */
  depositDueAt?: Date;
  /** The order leaves the open states (sets closedAt). */
  closes: boolean;
}

/**
 * Pure: decides whether `actor` may run `command` on an order in this state. Callers persist the result with
 * `updateMany({ where: { id, status: from } })`, so of two concurrent moves only one wins.
 */
export function transition(
  order: { kind: OrderKind; status: OrderStatus },
  actor: Actor,
  command: Command,
  now: Date,
): Result<Transition, TransitionError> {
  if (!Object.hasOwn(RULES, command)) return err("INVALID_TRANSITION");
  const rule = RULES[command];
  if (order.kind === "products" && order.status === "quoted") return err("INVALID_TRANSITION"); // has no quotes
  if (!rule.kinds.includes(order.kind) || !rule.from.includes(order.status)) return err("INVALID_TRANSITION");
  if (rule.actor !== actor) return err("FORBIDDEN");
  return ok({
    from: order.status,
    to: rule.to,
    ...(rule.to === "awaiting_deposit" && { depositDueAt: new Date(now.getTime() + DEPOSIT_WINDOW_HOURS * 3_600_000) }),
    closes: !isOpen(rule.to),
  });
}
