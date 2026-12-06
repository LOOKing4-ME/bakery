import { describe, expect, it } from "vitest";
import { refundPlan } from "./refunds";

const deposit = { id: "p-dep", purpose: "deposit" as const, amount: 40000 };
const balance = { id: "p-bal", purpose: "balance" as const, amount: 40000 };

describe("refundPlan", () => {
  it("gives everything back when the тогооч cancels, whatever was paid", () => {
    expect(refundPlan("baker", [deposit])).toEqual({ refunds: [{ paymentId: "p-dep", amount: 40000 }], forfeit: 0 });
    expect(refundPlan("baker", [deposit, balance])).toEqual({
      refunds: [
        { paymentId: "p-dep", amount: 40000 },
        { paymentId: "p-bal", amount: 40000 },
      ],
      forfeit: 0,
    });
  });

  it("keeps the deposit for the тогооч when the customer cancels", () => {
    expect(refundPlan("customer", [deposit])).toEqual({ refunds: [], forfeit: 40000 });
  });

  it("still returns a balance if one was somehow paid before a customer cancel", () => {
    expect(refundPlan("customer", [deposit, balance])).toEqual({ refunds: [{ paymentId: "p-bal", amount: 40000 }], forfeit: 40000 });
  });

  it("has nothing to do without payments", () => {
    expect(refundPlan("baker", [])).toEqual({ refunds: [], forfeit: 0 });
  });
});
