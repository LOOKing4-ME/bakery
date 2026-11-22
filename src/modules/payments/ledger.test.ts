import { describe, expect, it } from "vitest";
import { PAYOUT_HOLD_HOURS, bakeryBalance, signed } from "./ledger";

const HOUR = 3_600_000;
const NOW = new Date("2026-12-10T00:00:00Z");
const ago = (h: number) => new Date(NOW.getTime() - h * HOUR);

describe("signed", () => {
  it("adds money in and takes money out", () => {
    expect(signed("deposit", 40000)).toBe(40000);
    expect(signed("balance", 40000)).toBe(40000);
    expect(signed("refund", 40000)).toBe(-40000);
    expect(signed("payout", 40000)).toBe(-40000);
    expect(signed("forfeit", 40000)).toBe(0); // marks the kept deposit payable; the money is already in
  });

  it("takes only positive whole tögrög", () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) expect(() => signed("deposit", bad)).toThrow();
  });
});

describe("bakeryBalance", () => {
  it("holds an order's money until 48 hours after handover", () => {
    expect(PAYOUT_HOLD_HOURS).toBe(48);
    const entries = [
      { orderId: "o1", type: "deposit" as const, amount: 40000 },
      { orderId: "o1", type: "balance" as const, amount: 40000 },
    ];
    const order = (handedOverAt: Date | null) => new Map([["o1", { status: handedOverAt ? ("handed_over" as const) : ("ready" as const), handedOverAt }]]);
    expect(bakeryBalance(entries, order(null), NOW)).toEqual({ total: 80000, payable: 0, held: 80000 });
    expect(bakeryBalance(entries, order(ago(48 - 0.001)), NOW)).toEqual({ total: 80000, payable: 0, held: 80000 });
    expect(bakeryBalance(entries, order(ago(48)), NOW)).toEqual({ total: 80000, payable: 80000, held: 0 });
  });

  it("makes a kept deposit payable at once, and nets out refunds and payouts", () => {
    const entries = [
      { orderId: "kept", type: "deposit" as const, amount: 30000 },
      { orderId: "kept", type: "forfeit" as const, amount: 0 },
      { orderId: "back", type: "deposit" as const, amount: 20000 },
      { orderId: "back", type: "refund" as const, amount: -20000 },
      { orderId: "done", type: "deposit" as const, amount: 50000 },
      { orderId: null, type: "payout" as const, amount: -50000 },
    ];
    const orders = new Map([
      ["kept", { status: "cancelled" as const, handedOverAt: null }],
      ["back", { status: "cancelled" as const, handedOverAt: null }],
      ["done", { status: "handed_over" as const, handedOverAt: ago(100) }],
    ]);
    expect(bakeryBalance(entries, orders, NOW)).toEqual({ total: 30000, payable: 30000, held: 0 });
  });

  it("holds a disputed order however long ago it was handed over", () => {
    const entries = [{ orderId: "o1", type: "deposit" as const, amount: 40000 }];
    const disputed = new Map([["o1", { status: "handed_over" as const, handedOverAt: ago(100), disputed: true }]]);
    expect(bakeryBalance(entries, disputed, NOW)).toEqual({ total: 40000, payable: 0, held: 40000 });
    const settled = new Map([["o1", { status: "handed_over" as const, handedOverAt: ago(100), disputed: false }]]);
    expect(bakeryBalance(entries, settled, NOW)).toEqual({ total: 40000, payable: 40000, held: 0 });
  });

  it("never pays out an order it does not know", () => {
    expect(bakeryBalance([{ orderId: "ghost", type: "deposit", amount: 1000 }], new Map(), NOW)).toEqual({ total: 1000, payable: 0, held: 1000 });
  });
});
