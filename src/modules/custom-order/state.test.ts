import { describe, expect, it } from "vitest";
import { type Actor, type Command, OPEN_STATUSES, transition } from "./state";
import type { OrderKind, OrderStatus } from "@prisma/client";

const NOW = new Date("2026-11-18T10:00:00Z");
const DAY_LATER = new Date("2026-11-19T10:00:00Z");
const ALL: OrderStatus[] = ["requested", "quoted", "awaiting_deposit", "declined", "cancelled", "expired"];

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
];

const COMMANDS: Command[] = ["quote", "requote", "accept", "acceptProducts", "decline", "cancel", "expire"];
const ACTORS: Actor[] = ["customer", "baker", "system"];
const KINDS: OrderKind[] = ["custom", "products"];

describe("transition", () => {
  it.each(ALLOWED)("%s %s: %s %s → %s", (kind, status, actor, command, to) => {
    const result = transition({ kind, status }, actor, command, NOW);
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
            const result = transition({ kind, status }, actor, command, NOW);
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
      const result = transition({ kind, status }, actor, command, NOW);
      expect(result.ok && result.value.closes, `${command} → ${to}`).toBe(!OPEN_STATUSES.includes(to));
    }
  });
});
