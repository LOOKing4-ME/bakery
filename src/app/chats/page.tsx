import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/styles";
import { type BakerOrderRow, type CustomerOrderRow, type InboxTab, activeFirst, isDone, listBakeryOrders, listCustomerOrders } from "@/modules/custom-order";
import { imageUrl } from "@/lib/images/store";
import { requireUser } from "@/modules/identity";

export const metadata: Metadata = { title: "Чат" };

// Until cart-chat brings conversations of their own, every chat lives on an order: this page lists the open ones.
const OPEN_TABS: InboxTab[] = ["new", "quoted", "awaiting", "making", "ready"];

export default async function Chats() {
  const user = await requireUser();
  const mine: CustomerOrderRow[] = activeFirst(await listCustomerOrders(user.id)).filter((o) => !isDone(o.status));
  const bakery: BakerOrderRow[] =
    user.roles.includes("baker") && user.bakeryId
      ? (await Promise.all(OPEN_TABS.map((t) => listBakeryOrders(user.bakeryId!, t, new Date(), user.id)))).flat()
      : [];

  return (
    <main className="mx-auto flex max-w-md flex-col gap-7 px-6 pt-10">
      <h1 className="text-[30px] font-extrabold leading-tight tracking-tight">Чат</h1>

      {mine.length === 0 && bakery.length === 0 ? (
        <div className="mt-5">
          <EmptyState data-testid="no-chats">
            <p>Захиалга өгөхөд тогоочтой энд ярилцана.</p>
            <Link href="/" className={buttonClass("soft", "mt-4")}>
              Бэйкери хайх
            </Link>
          </EmptyState>
        </div>
      ) : (
        <>
          {bakery.length > 0 && <Section title="Миний бэйкерийн захиалга" rows={bakery.map((o) => ({ code: o.code, who: o.customerName, photo: o.customerAvatar, unread: o.unread, href: `/dashboard/orders/${o.code}#chat` }))} />}
          {mine.length > 0 && <Section title={bakery.length > 0 ? "Миний захиалга" : null} rows={mine.map((o) => ({ code: o.code, who: o.bakeryName, photo: null, unread: o.unread, href: `/orders/${o.code}#chat` }))} />}
        </>
      )}
    </main>
  );
}

type Row = { code: string; who: string; photo: string | null; unread: number; href: string };

function Section({ title, rows }: { title: string | null; rows: Row[] }) {
  return (
    <section aria-label={title ?? "Захиалгын чат"}>
      {title && <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wider text-muted">{title}</h2>}
      <ul data-testid="chat-list">
        {rows.map((r) => (
          <li key={r.code} className="border-b border-line last:border-b-0">
            <Link href={r.href} className="press flex items-center gap-4 py-[18px]" data-testid="chat-row">
              <span aria-hidden className="flex size-[52px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface text-lg font-extrabold">
                {r.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a small public image
                  <img src={imageUrl(r.photo)} alt="" className="size-full object-cover" data-testid="chat-avatar" />
                ) : (
                  r.who.slice(0, 1)
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-base [overflow-wrap:anywhere] ${r.unread > 0 ? "font-extrabold" : "font-bold"}`}>{r.who}</span>
                <span className="block text-[13px] text-muted">Захиалга {r.code}</span>
              </span>
              {r.unread > 0 && (
                <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-bold text-on-brand" aria-label={`${r.unread} уншаагүй`}>
                  {r.unread}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
