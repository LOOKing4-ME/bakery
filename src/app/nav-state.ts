// Which bottom bar to show and which item is current (SPEC-design-v2.md). Plain TS so the unit test can load it.

export type Key = "home" | "dashboard" | "chat" | "orders" | "profile";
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

export function navState(path: string, isBaker: boolean): { items: Item[]; active: Key | null } {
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

