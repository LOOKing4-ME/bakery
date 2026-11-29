"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

// The admin's side menu on a computer (canvas "18 · Админ самбар — компьютер"). On a phone the bottom bar does this.
const GROUPS: { title?: string; items: { label: string; href: string }[] }[] = [
  {
    items: [
      { label: "Самбар", href: "/admin" },
      { label: "Захиалга", href: "/admin/orders" },
      { label: "Бэйкериуд", href: "/admin/bakeries" },
    ],
  },
  { title: "Нүүр хуудас", items: [{ label: "Санал болгож буй", href: "/admin/featured" }] },
  {
    title: "Хяналт",
    items: [
      { label: "Маргаан", href: "/admin/disputes" },
      { label: "Данс шалгах", href: "/admin/bakeries?tab=reverify" },
    ],
  },
  {
    title: "Мөнгө",
    items: [
      { label: "Шилжүүлэг", href: "/admin/payouts" },
      { label: "Буцаалт", href: "/admin/refunds" },
    ],
  },
];

export function AdminMenu() {
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  const current = (href: string) => {
    const [p, q] = href.split("?tab=");
    if (p === "/admin") return path === "/admin";
    // «Бэйкериуд» is every tab but the bank accounts, which have their own entry.
    if (p === "/admin/bakeries") return path.startsWith(p) && (q === undefined ? tab !== "reverify" : tab === q);
    return path.startsWith(p);
  };
  return (
    <nav aria-label="Админ цэс" className="flex flex-col gap-7">
      {GROUPS.map((g, i) => (
        <div key={i} className="flex flex-col gap-0.5">
          {g.title && <span className="px-3 pb-1.5 text-xs font-bold uppercase tracking-wider text-muted">{g.title}</span>}
          {g.items.map((it) => {
            const on = current(it.href);
            return (
              <Link
                key={it.href}
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={`flex h-11 items-center rounded-xl px-3 text-[15px] ${on ? "bg-surface font-extrabold text-brand" : "font-semibold text-ink hover:bg-surface/60"}`}
              >
                {it.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
