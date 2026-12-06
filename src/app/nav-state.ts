// Which bottom bar to show and which item is current (SPEC-design-v2.md). Plain TS so the unit test can load it.

export type Key = "home" | "dashboard" | "chat" | "orders" | "profile" | "disputes" | "money";
export type Item = { key: Key; label: string; href: string; needsLogin: boolean };

const CUSTOMER: Item[] = [
  { key: "home", label: "Нүүр", href: "/", needsLogin: false },
  { key: "chat", label: "Чат", href: "/chats", needsLogin: true },
  { key: "orders", label: "Захиалга", href: "/orders", needsLogin: true },
  { key: "profile", label: "Профайл", href: "/profile", needsLogin: true },
];

const BAKER: Item[] = [
  { key: "dashboard", label: "Самбар", href: "/dashboard", needsLogin: true },
  { key: "orders", label: "Захиалга", href: "/dashboard/orders", needsLogin: true },
  { key: "chat", label: "Чат", href: "/chats", needsLogin: true },
  { key: "profile", label: "Профайл", href: "/profile", needsLogin: true },
];

// The admin on a phone (canvas "17 · Админ — утас"); on a computer the admin has its side menu instead.
const ADMIN: Item[] = [
  { key: "dashboard", label: "Самбар", href: "/admin", needsLogin: true },
  { key: "orders", label: "Захиалга", href: "/admin/orders", needsLogin: true },
  { key: "disputes", label: "Маргаан", href: "/admin/disputes", needsLogin: true },
  { key: "money", label: "Мөнгө", href: "/admin/payouts", needsLogin: true },
];

export function navState(path: string, isBaker: boolean): { items: Item[]; active: Key | null } {
  if (path.startsWith("/admin")) {
    const active: Key = path.startsWith("/admin/orders") ? "orders" : path.startsWith("/admin/disputes") ? "disputes" : /^\/admin\/(payouts|refunds)/.test(path) ? "money" : "dashboard";
    return { items: ADMIN, active };
  }
  if (isBaker && path.startsWith("/dashboard")) {
    const active: Key = path.startsWith("/dashboard/orders") ? "orders" : "dashboard";
    return { items: BAKER, active };
  }
  let active: Key | null = null;
  if (path === "/" || path.startsWith("/b/")) active = "home";
  else if (path.startsWith("/chats")) active = "chat";
  else if (path.startsWith("/orders")) active = "orders";
  else if (path.startsWith("/profile") || path.startsWith("/dashboard")) active = "profile";
  return { items: CUSTOMER, active };
}

