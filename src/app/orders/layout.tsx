import Link from "next/link";
import { requireUser } from "@/modules/identity";

export default async function OrdersLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">
      <nav className="mb-6 flex items-center justify-between text-sm">
        <Link href="/" className="font-semibold">
          Бэйкерийн захиалга
        </Link>
        <Link href="/orders" className="rounded-lg px-3 py-1.5 font-medium text-amber-800 hover:bg-amber-50">
          Миний захиалга
        </Link>
      </nav>
      {children}
    </main>
  );
}
