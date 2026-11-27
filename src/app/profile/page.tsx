import type { Metadata } from "next";
import Link from "next/link";
import { cardClass } from "@/components/ui/styles";
import { maskPhone, requireUser } from "@/modules/identity";
import { LogoutButton } from "./logout-button";

export const metadata: Metadata = { title: "Профайл" };

export default async function ProfilePage() {
  const user = await requireUser();
  const links = [
    { href: "/orders", label: "Захиалгууд" },
    { href: "/forgot", label: "Нууц үг солих" },
    ...(user.roles.includes("admin") ? [{ href: "/admin", label: "Админ" }] : []),
  ];

  return (
    <main className="mx-auto max-w-md px-4 pb-8 pt-8">
      <div className="flex flex-col items-center text-center">
        <span aria-hidden className="flex size-[104px] items-center justify-center rounded-full bg-tint text-[44px] font-extrabold text-brand">
          {user.name.slice(0, 1)}
        </span>
        <h1 className="mt-3 text-[25px] font-extrabold [overflow-wrap:anywhere]" data-testid="profile-name">
          {user.name}
        </h1>
        {user.phone && (
          <p className="text-muted" data-testid="profile-phone">
            {maskPhone(user.phone)}
          </p>
        )}
      </div>

      <Link
        href={user.bakeryId ? "/dashboard" : "/dashboard/bakery/new"}
        className="mt-6 flex min-h-[76px] items-center justify-between gap-3 rounded-[1.625rem] bg-brand px-5 text-on-brand hover:bg-brand-deep"
      >
        <span>
          <span className="block text-lg font-extrabold">{user.bakeryId ? "Миний бэйкери" : "Бэйкери нээх"}</span>
          <span className="block text-sm text-tint">{user.bakeryId ? "Захиалга, бүтээгдэхүүн, орлого" : "Хийсэн бүтээгдэхүүнээ энд зараарай"}</span>
        </span>
        <Chevron />
      </Link>

      <ul className={`mt-4 divide-y divide-line px-5 ${cardClass}`}>
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="flex min-h-[60px] items-center justify-between gap-3 text-[17px] font-bold">
              {l.label}
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-4">
        <LogoutButton />
      </div>
    </main>
  );
}

function Chevron() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}
