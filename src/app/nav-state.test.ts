import { describe, expect, it } from "vitest";
import { navState } from "./nav-state";

const keys = (path: string, baker = false) => {
  const s = navState(path, baker);
  return { items: s.items.map((i) => i.key), active: s.active };
};

describe("navState", () => {
  it("gives customers Нүүр, Чат, Захиалга, Профайл", () => {
    expect(keys("/").items).toEqual(["home", "chat", "orders", "profile"]);
  });
  it.each([
    ["/", "home"],
    ["/b/demo", "home"],
    ["/chats", "chat"],
    ["/orders/ABCD-2345", "orders"],
    ["/profile", "profile"],
    ["/dashboard/bakery/new", "profile"],
    ["/notifications", null],
    ["/login", null],
  ])("marks %s as %s", (path, active) => {
    expect(keys(path).active).toBe(active);
  });
  it("gives a тогооч Самбар, Захиалга, Чат, Профайл on their pages", () => {
    expect(keys("/dashboard", true)).toEqual({ items: ["dashboard", "orders", "chat", "profile"], active: "dashboard" });
    expect(keys("/dashboard/orders/ABCD-2345", true).active).toBe("orders");
    expect(keys("/dashboard/storefront", true).active).toBe("dashboard");
  });
  it("keeps the customer bar for a тогооч outside the dashboard", () => {
    expect(keys("/orders", true)).toEqual({ items: ["home", "chat", "orders", "profile"], active: "orders" });
  });
  it("gives the admin Самбар, Захиалга, Маргаан, Мөнгө on admin pages", () => {
    expect(keys("/admin")).toEqual({ items: ["dashboard", "orders", "disputes", "money"], active: "dashboard" });
    expect(keys("/admin/featured").active).toBe("dashboard");
    expect(keys("/admin/orders/ABCD-2345").active).toBe("orders");
    expect(keys("/admin/disputes/x").active).toBe("disputes");
    expect(keys("/admin/refunds").active).toBe("money");
  });
});
