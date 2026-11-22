import { describe, expect, it } from "vitest";
import { CUSTOMER_STATUS, customerStatus, eventLabel } from "./labels";

describe("labels", () => {
  it("say what a product order waits for: the тогооч taking it, not a quote", () => {
    expect(customerStatus("requested")).toBe(CUSTOMER_STATUS.requested);
    expect(customerStatus("requested", "products")).toBe("Тогооч хүлээж авахыг хүлээж байна");
    expect(customerStatus("awaiting_deposit", "products")).toBe(CUSTOMER_STATUS.awaiting_deposit);
  });

  it("name each history event, by order kind", () => {
    expect(eventLabel({ from: null, to: "requested" })).toBe("Хүсэлт илгээсэн");
    expect(eventLabel({ from: null, to: "requested" }, "products")).toBe("Захиалга илгээсэн");
    expect(eventLabel({ from: "requested", to: "quoted" })).toBe("Үнийн санал илгээсэн");
    expect(eventLabel({ from: "quoted", to: "quoted" })).toBe("Үнийн санал шинэчилсэн");
    expect(eventLabel({ from: "quoted", to: "awaiting_deposit" })).toBe("Зөвшөөрсөн — урьдчилгаа хүлээж байна");
    expect(eventLabel({ from: "requested", to: "awaiting_deposit" }, "products")).toBe("Тогооч хүлээж авсан — урьдчилгаа хүлээж байна");
    expect(eventLabel({ from: "requested", to: "cancelled" }, "products")).toBe("Цуцалсан");
  });
});
