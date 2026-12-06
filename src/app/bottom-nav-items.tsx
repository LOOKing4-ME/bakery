"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type Key, navState } from "./nav-state";

// Bottom navigation (SPEC-design-v2.md): a floating dark glass bar with four icons; the current one sits on a light
// pill. Customers: Нүүр, Чат, Захиалга, Профайл. On the тогооч's pages: Самбар, Захиалга, Чат, Профайл.
// Notifications moved to the bell at the top of the home page.

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Icon({ name }: { name: Key }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden {...stroke}>
      {name === "home" && <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />}
      {name === "dashboard" && (
        <>
          <rect x="4" y="4" width="7" height="7" rx="1.5" />
          <rect x="13" y="4" width="7" height="7" rx="1.5" />
          <rect x="4" y="13" width="7" height="7" rx="1.5" />
          <rect x="13" y="13" width="7" height="7" rx="1.5" />
        </>
      )}
      {name === "chat" && <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />}
      {name === "disputes" && (
        <>
          <path d="M12 3l9 16H3z" />
          <path d="M12 10v4M12 17v.01" />
        </>
      )}
      {name === "money" && (
        <>
          <rect x="3" y="6" width="18" height="13" rx="2" />
          <path d="M3 10h18M7 15h3" />
        </>
      )}
      {name === "orders" && (
        <>
          <path d="M6 7h12l-1 13H7z" />
          <path d="M9 7a3 3 0 0 1 6 0" />
        </>
      )}
      {name === "profile" && (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </>
      )}
    </svg>
  );
}

export function BottomNavItems({ signedIn, isBaker }: { signedIn: boolean; isBaker: boolean }) {
  const { items, active } = navState(usePathname(), isBaker);
  return (
    <ul className="grid h-full grid-cols-4 gap-1">
      {items.map((item) => {
        const isActive = item.key === active;
        const href = item.needsLogin && !signedIn ? `/login?next=${encodeURIComponent(item.href)}` : item.href;
        return (
          <li key={item.key}>
            <Link
              href={href}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              data-testid={`nav-${item.key}`}
              data-nav-pill={isActive ? "" : undefined}
              className={`press flex h-[52px] items-center justify-center rounded-full text-white ${isActive ? "bg-white/20" : "hover:bg-white/10"}`}
            >
              <Icon name={item.key} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
