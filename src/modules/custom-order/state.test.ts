import { describe, expect, it } from "vitest";
import { type Actor, type Command, OPEN_STATUSES, transition } from "./state";
import type { OrderKind, OrderStatus } from "@prisma/client";

const NOW = new Date("2026-11-18T10:00:00Z");
const DAY_LATER = new Date("2026-11-19T10:00:00Z");
const ALL: OrderStatus[] = [
  "requested",
  "quoted",
  "awaiting_deposit",
  "in_progress",
  "awaiting_balance",
  "ready",
  "handed_over",
  "declined",
  "cancelled",
  "expired",
];
const CLOSED: OrderStatus[] = ["handed_over", "declined", "cancelled", "expired"];

// Every allowed move. Anything not listed here must be refused.
const ALLOWED: [OrderKind, OrderStatus, Actor, Command, OrderStatus][] = [
  ["custom", "requested", "baker", "quote", "quoted"],
  ["custom", "quoted", "baker", "requote", "quoted"],
  ["custom", "quoted", "customer", "accept", "awaiting_deposit"],
  ["products", "requested", "baker", "acceptProducts", "awaiting_deposit"],
  ["custom", "requested", "baker", "decline", "declined"],
  ["custom", "quoted", "baker", "decline", "declined"],
  ["products", "requested", "baker", "decline", "declined"],
  ["custom", "requested", "customer", "cancel", "cancelled"],
  ["custom", "quoted", "customer", "cancel", "cancelled"],
  ["custom", "awaiting_deposit", "customer", "cancel", "cancelled"],
  ["products", "requested", "customer", "cancel", "cancelled"],
  ["products", "awaiting_deposit", "customer", "cancel", "cancelled"],
  ["custom", "requested", "system", "expire", "expired"],
  ["custom", "quoted", "system", "expire", "expired"],
  ["custom", "awaiting_deposit", "system", "expire", "expired"],
  ["products", "requested", "system", "expire", "expired"],
  ["products", "awaiting_deposit", "system", "expire", "expired"],
  // payments (SPEC-payments.md)
  ...(["custom", "products"] as const).flatMap((k): [OrderKind, OrderStatus, Actor, Command, OrderStatus][] => [
    [k, "awaiting_deposit", "system", "depositPaid", "in_progress"],
    [k, "in_progress", "baker", "markReady", "awaiting_balance"],
    [k, "awaiting_balance", "system", "balancePaid", "ready"],
    [k, "ready", "baker", "handOver", "handed_over"],
    [k, "in_progress", "customer", "cancelPaid", "cancelled"],
    [k, "in_progress", "baker", "bakerCancel", "cancelled"],
    [k, "awaiting_balance", "baker", "bakerCancel", "cancelled"],
    [k, "ready", "baker", "bakerCancel", "cancelled"],
  ]),
];

const COMMANDS: Command[] = [
  "quote",
  "requote",
  "accept",
  "acceptProducts",
  "decline",
  "cancel",
  "expire",
  "depositPaid",
  "markReady",
  "balancePaid",
  "handOver",
  "cancelPaid",
  "bakerCancel",
];
const ACTORS: Actor[] = ["customer", "baker", "system"];
const KINDS: OrderKind[] = ["custom", "products"];

describe("transition", () => {
  it.each(ALLOWED)("%s %s: %s %s → %s", (kind, status, actor, command, to) => {
    const result = transition({ kind, status, balance: 1000 }, actor, command, NOW);
    expect(result).toEqual({ ok: true, value: expect.objectContaining({ from: status, to }) });
  });

  it("refuses every other combination of kind, status, actor and command", () => {
    let refused = 0;
    for (const kind of KINDS)
      for (const status of ALL)
        for (const actor of ACTORS)
          for (const command of COMMANDS) {
            const allowed = ALLOWED.some(([k, s, a, c]) => k === kind && s === status && a === actor && c === command);
            if (allowed) continue;
            const result = transition({ kind, status, balance: 1000 }, actor, command, NOW);
            expect(result.ok, `${kind} ${status} ${actor} ${command}`).toBe(false);
            refused++;
          }
    expect(refused).toBe(KINDS.length * ALL.length * ACTORS.length * COMMANDS.length - ALLOWED.length);
  });

  it("says FORBIDDEN when the move exists but this actor may not make it, otherwise INVALID_TRANSITION", () => {
    expect(transition({ kind: "custom", status: "quoted" }, "baker", "accept", NOW)).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(transition({ kind: "custom", status: "requested" }, "customer", "decline", NOW)).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(transition({ kind: "custom", status: "awaiting_deposit" }, "baker", "cancel", NOW)).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(transition({ kind: "custom", status: "requested" }, "customer", "accept", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    expect(transition({ kind: "products", status: "requested" }, "baker", "quote", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    expect(transition({ kind: "custom", status: "declined" }, "customer", "cancel", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });

  it("starts the 24-hour deposit clock only when an order reaches awaiting_deposit", () => {
    const accepted = transition({ kind: "custom", status: "quoted" }, "customer", "accept", NOW);
    expect(accepted.ok && accepted.value.depositDueAt).toEqual(DAY_LATER);
    const taken = transition({ kind: "products", status: "requested" }, "baker", "acceptProducts", NOW);
    expect(taken.ok && taken.value.depositDueAt).toEqual(DAY_LATER);
    const quoted = transition({ kind: "custom", status: "requested" }, "baker", "quote", NOW);
    expect(quoted.ok && quoted.value.depositDueAt).toBeUndefined();
  });

  it("marks the closing moves as closed", () => {
    for (const [kind, status, actor, command, to] of ALLOWED) {
      const result = transition({ kind, status, balance: 1000 }, actor, command, NOW);
      expect(result.ok && result.value.closes, `${command} → ${to}`).toBe(CLOSED.includes(to));
    }
  });
});

describe("transition after payment", () => {
  it("goes straight to ready when nothing is left to pay, and needs to know the balance", () => {
    const order = (balance?: number) => ({ kind: "custom" as const, status: "in_progress" as const, balance });
    expect(transition(order(0), "baker", "markReady", NOW)).toEqual({ ok: true, value: expect.objectContaining({ to: "ready" }) });
    expect(transition(order(5000), "baker", "markReady", NOW)).toEqual({ ok: true, value: expect.objectContaining({ to: "awaiting_balance" }) });
    expect(transition(order(), "baker", "markReady", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });

  it("lets the customer cancel only before the тогооч marks it ready; the тогооч until handover", () => {
    expect(transition({ kind: "custom", status: "awaiting_balance" }, "customer", "cancelPaid", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    expect(transition({ kind: "custom", status: "in_progress" }, "customer", "bakerCancel", NOW)).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(transition({ kind: "custom", status: "in_progress" }, "customer", "cancel", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    expect(transition({ kind: "custom", status: "handed_over" }, "baker", "bakerCancel", NOW)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
  });

  it("keeps paid orders out of the open (expirable) states", () => {
    for (const s of ["in_progress", "awaiting_balance", "ready", "handed_over"] as const) expect(OPEN_STATUSES).not.toContain(s);
  });
});
