import Link from "next/link";
import { getCurrentUser, logoutAction } from "@/modules/identity";

export default async function Home() {
  const user = await getCurrentUser();
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <header className="mb-12 flex items-center justify-between">
        <span className="text-lg font-semibold">Бэйкерийн захиалга</span>
        {user ? (
          <form action={logoutAction} className="flex flex-wrap items-center justify-end gap-3 text-sm">
            <Link href="/dashboard" className="rounded-lg px-3 py-1.5 font-medium text-amber-800 hover:bg-amber-50">
              {user.bakeryId ? "Миний бэйкер" : "Бэйкер нээх"}
            </Link>
            <span data-testid="current-user">{user.name}</span>
            <button type="submit" className="rounded-lg border border-stone-300 px-3 py-1.5 hover:bg-stone-100">
              Гарах
            </button>
          </form>
        ) : (
          <nav className="flex gap-3 text-sm">
            <Link href="/login" className="rounded-lg px-3 py-1.5 hover:bg-stone-100">
              Нэвтрэх
            </Link>
            <Link href="/register" className="rounded-lg bg-amber-700 px-3 py-1.5 text-white hover:bg-amber-800">
              Бүртгүүлэх
            </Link>
          </nav>
        )}
      </header>
      <h1 className="text-3xl font-semibold">Арга хэмжээндээ тохирсон тортоо захиалаарай</h1>
      <p className="mt-3 text-stone-600">Боовчид удахгүй энд дэлгүүрээ нээнэ.</p>
    </main>
  );
}
