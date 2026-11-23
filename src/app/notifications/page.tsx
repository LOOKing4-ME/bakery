import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/styles";
import { ubDayLabel, ubTime } from "@/lib/ub-time";
import { requireUser } from "@/modules/identity";
import { type NotificationItem, listNotifications } from "@/modules/notifications";
import { markAllReadAction } from "@/modules/notifications/actions";

export const metadata: Metadata = { title: "Мэдэгдэл" };

type Props = { searchParams: Promise<{ page?: string }> };

export default async function NotificationsPage({ searchParams }: Props) {
  const user = await requireUser();
  const { items, page, pages } = await listNotifications(user.id, Number.parseInt((await searchParams).page ?? "1", 10));
  const anyUnread = items.some((n) => !n.read);
  const now = new Date();
  // Newest first, so items of one day are next to each other.
  const days: { label: string; items: NotificationItem[] }[] = [];
  for (const n of items) {
    const label = ubDayLabel(n.createdAt, now);
    if (days.at(-1)?.label === label) days.at(-1)!.items.push(n);
    else days.push({ label, items: [n] });
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-8 pt-5">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 className="text-[28px] font-extrabold leading-tight">Мэдэгдэл</h1>
        {anyUnread && (
          <form action={markAllReadAction}>
            <button type="submit" className="min-h-11 rounded-full px-3 text-[15px] font-bold text-brand hover:bg-tint" data-testid="mark-all-read">
              Бүгдийг уншсан
            </button>
          </form>
        )}
      </div>
      {items.length === 0 ? (
        <div className="mt-4">
          <EmptyState data-testid="no-notifications">Мэдэгдэл алга байна.</EmptyState>
        </div>
      ) : (
        days.map((day) => (
          <section key={day.label} aria-label={day.label}>
            <h2 className="mb-2.5 mt-5 font-extrabold text-muted" data-testid="notification-day">
              {day.label}
            </h2>
            <ul className="space-y-2.5">
              {day.items.map((n) => (
                <li key={n.id}>
                  <a
                    href={`/notifications/${n.id}`}
                    className={`flex items-center gap-3.5 rounded-[1.375rem] px-4 py-3.5 ${n.read ? "bg-surface/60" : "bg-tint"}`}
                    data-testid="notification"
                    data-read={n.read ? "true" : "false"}
                  >
                    <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${n.read ? "bg-line" : "bg-danger"}`} />
                    <span className="min-w-0 flex-1">
                      {!n.read && <span className="sr-only">Уншаагүй: </span>}
                      <span className={`block text-[15px] leading-snug [overflow-wrap:anywhere] ${n.read ? "" : "font-extrabold"}`}>{n.text}</span>
                      <span className="mt-0.5 block text-sm text-muted">{ubTime(n.createdAt)}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-between gap-3 text-sm font-bold" aria-label="Хуудас">
          {page > 1 ? (
            <Link href={`/notifications?page=${page - 1}`} className={buttonClass("soft")}>
              ← Шинэ
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            {page}/{pages}
          </span>
          {page < pages ? (
            <Link href={`/notifications?page=${page + 1}`} className={buttonClass("soft")}>
              Хуучин →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </main>
  );
}
