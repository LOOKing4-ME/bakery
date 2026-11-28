import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { cardClass } from "@/components/ui/styles";
import { maskPhone, requireUser } from "@/modules/identity";
import { THEME_COOKIE, readTheme } from "@/app/theme";
import { LogoutButton } from "./logout-button";
import { ThemeSwitch } from "./theme-switch";

export const metadata: Metadata = { title: "Профайл" };

export default async function ProfilePage() {
  const user = await requireUser();
  const saved = readTheme((await cookies()).get(THEME_COOKIE)?.value);
  const links = [
    { href: "/orders", label: "Захиалгууд" },
    { href: "/forgot", label: "Нууц үг солих" },
    ...(user.roles.includes("admin")
      ? [{ href: "/admin", label: "Админ" }]
      : []),
  ];

  return (
    <main className="mx-auto max-w-md px-4 pb-8 pt-12">
      <div className="flex items-center gap-[18px]">
        <span
          aria-hidden
          className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-surface text-[28px] font-extrabold"
        >
          {user.name.slice(0, 1)}
        </span>
        <div className="min-w-0">
          <h1
            className="text-[26px] font-extrabold tracking-tight [overflow-wrap:anywhere]"
            data-testid="profile-name"
          >
            {user.name}
          </h1>
          {user.phone && (
            <p className="text-muted" data-testid="profile-phone">
              {maskPhone(user.phone)}
            </p>
          )}
        </div>
      </div>

      <Link
        href={user.bakeryId ? "/dashboard" : "/dashboard/bakery/new"}
        className={`press mt-8 flex items-center justify-between gap-4 p-6 ${cardClass}`}
      >
        <span>
          <span className="block text-lg font-extrabold">
            {user.bakeryId ? "Миний бэйкери" : "Бэйкери нээх"}
          </span>
          <span className="mt-1 block text-sm text-muted">
            {user.bakeryId
              ? "Захиалга, бүтээгдэхүүн, орлого"
              : "Хийсэн бүтээгдэхүүнээ энд зараарай"}
          </span>
        </span>
        <span
          aria-hidden
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand"
        >
          <Chevron />
        </span>
      </Link>

      <ul className="mt-6 divide-y divide-line border-b border-line">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="flex min-h-[60px] items-center justify-between gap-3 text-[17px] font-bold"
            >
              {l.label}
              <Chevron />
            </Link>
          </li>
        ))}
        <li>
          <ThemeSwitch saved={saved} />
        </li>
      </ul>

      <div className="mt-4">
        <LogoutButton />
      </div>
    </main>
  );
}

function Chevron() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}
