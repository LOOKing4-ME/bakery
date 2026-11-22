import type { Metadata } from "next";
import Link from "next/link";
import { ubMonthDayTime } from "@/lib/ub-time";
import { requireUser } from "@/modules/identity";
import { listNotifications } from "@/modules/notifications";
import { markAllReadAction } from "@/modules/notifications/actions";

export const metadata: Metadata = { title: "Мэдэгдэл" };

type Props = { searchParams: Promise<{ page?: string }> };

export default async function NotificationsPage({ searchParams }: Props) {
  const user = await requireUser();
  const { items, page, pages } = await listNotifications(user.id, Number.parseInt((await searchParams).page ?? "1", 10));
  const anyUnread = items.some((n) => !n.read);

  return (
    <main className="mx-auto max-w-2xl px-4 pt-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Мэдэгдэл</h1>
        {anyUnread && (
          <form action={markAllReadAction}>
            <button type="submit" className="rounded-lg px-3 py-1.5 text-sm font-medium text-amber-800 hover:bg-amber-50" data-testid="mark-all-read">
              Бүгдийг уншсан
            </button>
          </form>
        )}
      </div>
      {items.length === 0 ? (
        <p className="rounded-lg bg-white p-6 text-center text-stone-600" data-testid="no-notifications">
          Мэдэгдэл алга байна.
        </p>
      ) : (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {items.map((n) => (
            <li key={n.id}>
              <a
                href={`/notifications/${n.id}`}
                className={`flex gap-3 px-4 py-3 hover:bg-stone-50 ${n.read ? "" : "bg-amber-50/60"}`}
                data-testid="notification"
                data-read={n.read ? "true" : "false"}
              >
                <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-[#7a1f1f]"}`} />
                <span className="min-w-0 flex-1">
                  <span className={`block break-words text-sm ${n.read ? "text-stone-700" : "font-medium text-stone-900"}`}>{n.text}</span>
                  <span className="mt-0.5 block text-xs text-stone-500">{ubMonthDayTime(n.createdAt)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav className="mt-4 flex justify-between text-sm" aria-label="Хуудас">
          {page > 1 ? <Link href={`/notifications?page=${page - 1}`} className="text-amber-800">← Шинэ</Link> : <span />}
          <span className="text-stone-500">
            {page}/{pages}
          </span>
          {page < pages ? <Link href={`/notifications?page=${page + 1}`} className="text-amber-800">Хуучин →</Link> : <span />}
        </nav>
      )}
    </main>
  );
}
