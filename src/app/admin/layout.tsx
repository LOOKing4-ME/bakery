import { cookies } from "next/headers";
import { Suspense } from "react";
import { LogoutButton } from "@/app/profile/logout-button";
import { ThemeSwitch } from "@/app/profile/theme-switch";
import { THEME_COOKIE, readTheme } from "@/app/theme";
import { requireRole } from "@/modules/identity";
import { AdminMenu } from "./admin-menu";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin");
  const saved = readTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    // data-admin-shell: on a computer the side menu replaces the bottom bar (globals.css).
    <div data-admin-shell="" className="lg:flex lg:min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-7 border-r border-line px-5 py-8 lg:flex">
        <div className="flex items-center gap-3 px-3">
          <span aria-hidden className="flex size-9 items-center justify-center rounded-xl bg-surface font-extrabold">
            Б
          </span>
          <span className="font-extrabold">Админ</span>
        </div>
        <Suspense>
          <AdminMenu />
        </Suspense>
        <div className="mt-auto flex flex-col gap-2 px-3">
          <ThemeSwitch saved={saved} />
          <LogoutButton />
        </div>
      </aside>
      <div className="min-w-0 flex-1 px-4 py-12 lg:px-12 lg:py-10">
        <div className="mx-auto max-w-5xl">{children}</div>
        {/* On a phone the admin has no side menu or profile tab: dark mode and logging out sit under every page. */}
        <div className="mx-auto mt-10 flex max-w-md flex-col gap-2 border-t border-line pb-28 pt-4 lg:hidden">
          <ThemeSwitch saved={saved} />
          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
