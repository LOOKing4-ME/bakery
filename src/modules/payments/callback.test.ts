import { describe, expect, it, vi } from "vitest";

// The secret check, with a configured QPAY_CALLBACK_SECRET (the test environment has none).
vi.mock("@/lib/env", () => ({ env: () => ({ QPAY_CALLBACK_SECRET: "s".repeat(32) }) }));
vi.mock("./confirm", () => ({ confirmInvoice: vi.fn(async () => ({ ok: true, value: { outcome: "recorded" } })) }));

const { handleQPayCallback } = await import("./callback");
const { confirmInvoice } = await import("./confirm");

describe("handleQPayCallback with a secret", () => {
  it("answers 404 without the right token, before looking anything up", async () => {
    for (const token of [null, "", "s".repeat(31), "t".repeat(32)]) {
      expect(await handleQPayCallback("inv-1", token)).toEqual({ status: 404, body: "Not found" });
    }
    expect(confirmInvoice).not.toHaveBeenCalled();
    expect(await handleQPayCallback("inv-1", "s".repeat(32))).toEqual({ status: 200, body: "SUCCESS" });
  });
});
