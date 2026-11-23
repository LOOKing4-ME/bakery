import { OrderStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { activeFirst, customerAction, isDone, orderProgress, statusTone } from "./progress";

describe("orderProgress", () => {
  it("places every open status on the custom and product tracks", () => {
    const at = (s: OrderStatus, kind: "custom" | "products") => {
      const p = orderProgress(s, kind);
      return p && `${p.steps[p.at]} ${p.at + 1}/${p.steps.length}`;
    };
    expect(at("requested", "custom")).toBe("Хүсэлт 1/6");
    expect(at("quoted", "custom")).toBe("Үнэ 2/6");
    expect(at("awaiting_deposit", "custom")).toBe("Урьдчилгаа 3/6");
    expect(at("ready", "custom")).toBe("Бэлэн 5/6");
    expect(at("handed_over", "custom")).toBe("Авсан 6/6");
    expect(at("requested", "products")).toBe("Захиалга 1/5");
    expect(at("awaiting_deposit", "products")).toBe("Урьдчилгаа 2/5");
    expect(at("in_progress", "products")).toBe("Хийж байна 3/5");
    expect(at("handed_over", "products")).toBe("Авсан 5/5");
  });

  it("has no track for orders that ended early", () => {
    for (const s of ["declined", "cancelled", "expired"] as const) expect(orderProgress(s, "custom")).toBeNull();
  });
});

describe("customerAction", () => {
  it("names the customer's next step, if it is their turn", () => {
    const turns = Object.fromEntries(Object.values(OrderStatus).map((s) => [s, customerAction(s, false)]));
    expect(turns).toEqual({
      requested: null,
      quoted: "accept",
      awaiting_deposit: "pay_deposit",
      in_progress: null,
      awaiting_balance: "pay_balance",
      ready: null,
      handed_over: "review",
      declined: null,
      cancelled: null,
      expired: null,
    });
    expect(customerAction("handed_over", true)).toBeNull();
  });
});

describe("lists and badges", () => {
  it("keeps open orders, those waiting for the customer first", () => {
    const orders = (["in_progress", "cancelled", "quoted", "requested", "awaiting_balance", "handed_over"] as const).map((status, i) => ({ status, i }));
    expect(activeFirst(orders).map((o) => o.i)).toEqual([2, 4, 0, 3]);
    expect(orders.filter((o) => isDone(o.status)).map((o) => o.i)).toEqual([1, 5]);
  });

  it("shows whose turn it is", () => {
    expect(statusTone("quoted", "customer")).toContain("bg-brand");
    expect(statusTone("quoted", "baker")).toContain("bg-tint");
    expect(statusTone("requested", "baker")).toContain("bg-brand");
    expect(statusTone("ready", "customer")).toContain("success");
    expect(statusTone("expired", "customer")).toContain("text-muted");
  });
});
