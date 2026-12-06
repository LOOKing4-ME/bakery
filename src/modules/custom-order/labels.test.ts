import { describe, expect, it } from "vitest";
import { BAKER_STATUS, CUSTOMER_STATUS, customerStatus, eventLabel } from "./labels";

describe("labels", () => {
  it("say what a product order waits for: the тогооч taking it, not a quote", () => {
    expect(customerStatus("requested")).toBe(CUSTOMER_STATUS.requested);
    expect(customerStatus("requested", "products")).toBe("Тогооч хүлээж авахыг хүлээж байна");
    expect(customerStatus("awaiting_deposit", "products")).toBe("Төлбөр хүлээж байна"); // paid in full at once
    expect(customerStatus("ready", "products")).toBe(CUSTOMER_STATUS.ready);
  });

  it("name each history event, by order kind", () => {
    expect(eventLabel({ from: null, to: "requested" })).toBe("Хүсэлт илгээсэн");
    expect(eventLabel({ from: null, to: "requested" }, "products")).toBe("Захиалга илгээсэн");
    expect(eventLabel({ from: "requested", to: "quoted" })).toBe("Үнийн санал илгээсэн");
    expect(eventLabel({ from: "quoted", to: "quoted" })).toBe("Үнийн санал шинэчилсэн");
    expect(eventLabel({ from: "quoted", to: "awaiting_deposit" })).toBe("Зөвшөөрсөн — урьдчилгаа хүлээж байна");
    expect(eventLabel({ from: "requested", to: "awaiting_deposit" }, "products")).toBe("Тогооч хүлээж авсан — урьдчилгаа хүлээж байна");
    expect(eventLabel({ from: null, to: "awaiting_deposit" }, "products")).toBe("Захиалга үүсгэсэн — төлбөр хүлээж байна");
    expect(eventLabel({ from: "awaiting_deposit", to: "in_progress" }, "products")).toBe("Төлбөр төлөгдсөн");
    expect(eventLabel({ from: "requested", to: "cancelled" }, "products")).toBe("Цуцалсан");
  });

  it("name the paid stages on both sides", () => {
    expect(customerStatus("in_progress")).toBe("Урьдчилгаа төлөгдсөн — хийж байна");
    expect(customerStatus("awaiting_balance")).toBe("Бэлэн — үлдэгдлээ төлнө үү");
    expect(customerStatus("ready")).toBe("Бэлэн — авахад бэлэн");
    expect(customerStatus("handed_over")).toBe("Хүлээлгэж өгсөн");
    expect(BAKER_STATUS.in_progress).toBe("Хийж байна");
    expect(BAKER_STATUS.awaiting_balance).toBe("Үлдэгдэл хүлээж буй");
    expect(eventLabel({ from: "awaiting_deposit", to: "in_progress" })).toBe("Урьдчилгаа төлөгдсөн");
    expect(eventLabel({ from: "in_progress", to: "awaiting_balance" })).toBe("Тогооч бэлэн болгосон — үлдэгдэл хүлээж байна");
    expect(eventLabel({ from: "in_progress", to: "ready" })).toBe("Тогооч бэлэн болгосон");
    expect(eventLabel({ from: "awaiting_balance", to: "ready" })).toBe("Үлдэгдэл төлөгдсөн");
    expect(eventLabel({ from: "ready", to: "handed_over" })).toBe("Хүлээлгэж өгсөн");
  });
});
