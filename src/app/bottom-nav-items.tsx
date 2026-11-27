"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Bottom navigation (SPEC-notifications.md), after the user's design: a bar along the bottom; the current item is a
// long maroon pill with its icon and name, the others round white buttons with an icon.

type Key = "home" | "notifications" | "orders" | "profile";

const ITEMS: { key: Key; label: string; href: string; needsLogin: boolean }[] = [
  { key: "home", label: "Нүүр", href: "/", needsLogin: false },
  { key: "notifications", label: "Мэдэгдэл", href: "/notifications", needsLogin: true },
  { key: "orders", label: "Захиалга", href: "/orders", needsLogin: true },
  { key: "profile", label: "Профайл", href: "/profile", needsLogin: true },
];

function activeKey(path: string): Key | null {
  if (path === "/" || path.startsWith("/b/")) return "home";
  if (path.startsWith("/notifications")) return "notifications";
  if (path.startsWith("/orders")) return "orders";
  if (path.startsWith("/profile") || path.startsWith("/dashboard")) return "profile";
  return null;
}

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Icon({ name }: { name: Key }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden {...stroke}>
      {name === "home" && (
        <>
          <path d="M4.5 10.2 12 4l7.5 6.2V18a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z" />
          <path d="M12 14.5v2" />
        </>
      )}
      {name === "notifications" && (
        <>
          <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </>
      )}
      {name === "orders" && (
        <>
          <path d="M5.5 8.5h13l-1 11h-11z" />
          <path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" />
        </>
      )}
      {name === "profile" && (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
        </>
      )}
    </svg>
  );
}

export function BottomNavItems({ signedIn, unread }: { signedIn: boolean; unread: number }) {
  const active = activeKey(usePathname());
  const badge = unread > 9 ? "9+" : String(unread);
  return (
    <ul className="flex items-center justify-between gap-1">
      {ITEMS.map((item) => {
        const isActive = item.key === active;
        const href = item.needsLogin && !signedIn ? `/login?next=${encodeURIComponent(item.href)}` : item.href;
        const showBadge = item.key === "notifications" && signedIn && unread > 0;
        return (
          <li key={item.key} className={isActive ? "shrink-0" : ""}>
            <Link
              href={href}
              aria-label={showBadge ? `${item.label}, ${unread} уншаагүй` : item.label}
              aria-current={isActive ? "page" : undefined}
              data-testid={`nav-${item.key}`}
              data-nav-pill={isActive ? "" : undefined}
              className={
                isActive
                  ? "flex h-14 items-center gap-2.5 rounded-full bg-brand-deep py-1.5 pl-1.5 pr-5 text-on-brand"
                  : "relative flex h-14 w-14 items-center justify-center rounded-full bg-surface text-brand-deep hover:bg-field"
              }
            >
              {isActive ? (
                <>
                  <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-brand">
                    <Icon name={item.key} />
                    {showBadge && <Badge text={badge} />}
                  </span>
                  <span className="text-[15px] font-extrabold">{item.label}</span>
                </>
              ) : (
                <>
                  <Icon name={item.key} />
                  {showBadge && <Badge text={badge} />}
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <span
      className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-semibold leading-none text-on-brand ring-2 ring-surface"
      data-testid="unread-notifications"
    >
      {text}
    </span>
  );
}
