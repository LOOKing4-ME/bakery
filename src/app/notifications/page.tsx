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
    <main className="mx-auto flex max-w-md flex-col gap-7 px-6 pb-8 pt-6">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" data-back="" aria-label="Нүүр хуудас руу буцах" className="flex size-11 items-center justify-center rounded-full border border-line bg-field">
          <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        {anyUnread && (
          <form action={markAllReadAction}>
            <button type="submit" className="min-h-11 rounded-full px-3 text-[15px] font-bold text-brand hover:bg-tint" data-testid="mark-all-read">
              Бүгдийг уншсан
            </button>
          </form>
        )}
      </div>
      <h1 className="-mt-1 text-[30px] font-extrabold leading-tight tracking-tight">Мэдэгдэл</h1>
      {items.length === 0 ? (
        <EmptyState data-testid="no-notifications">Мэдэгдэл алга байна.</EmptyState>
      ) : (
        days.map((day) => (
          <section key={day.label} aria-label={day.label}>
            <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wider text-muted" data-testid="notification-day">
              {day.label}
            </h2>
            <ul>
              {day.items.map((n) => (
                <li key={n.id} className="border-b border-line last:border-b-0">
                  <a
                    href={`/notifications/${n.id}`}
                    className="flex gap-3.5 py-3.5"
                    data-testid="notification"
                    data-read={n.read ? "true" : "false"}
                  >
                    <span aria-hidden className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? "" : "bg-brand"}`} />
                    <span className="min-w-0 flex-1">
                      {!n.read && <span className="sr-only">Уншаагүй: </span>}
                      <span className={`block text-base leading-snug [overflow-wrap:anywhere] ${n.read ? "font-semibold" : "font-extrabold"}`}>{n.text}</span>
                      <span className="mt-1 block text-sm text-muted">{ubTime(n.createdAt)}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {pages > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm font-bold" aria-label="Хуудас">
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
