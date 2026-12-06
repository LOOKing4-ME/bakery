import Link from "next/link";
import { adminQueueCounts, requireRole } from "@/modules/identity";
import { payoutQueue } from "@/modules/payments";
import { listDisputes, listOpenRefunds } from "@/modules/platform-admin";
import { MAX_FEATURED, featuredForAdmin } from "@/modules/storefront";

export const metadata = { title: "Самбар" };

/** The admin's «Самбар» (canvas "18 · Админ — самбар"): what needs attention today, and the way to each part. */
export default async function AdminDashboard() {
  const user = await requireRole("admin");
  const [queues, disputes, payouts, refunds, featured] = await Promise.all([adminQueueCounts(), listDisputes(), payoutQueue(), listOpenRefunds(), featuredForAdmin()]);
  const open = disputes.filter((d) => d.status === "open").length;
  const stats = [
    { label: "Шалгах бэйкери", value: queues.review, href: "/admin/bakeries" },
    { label: "Шилжүүлэг хүлээгдэж буй", value: payouts.filter((p) => p.payable > 0).length, href: "/admin/payouts" },
    { label: "Буцаалт", value: refunds.length, href: "/admin/refunds" },
  ];
  const rows = (items: { title: string; hint: string; value: string | number; href: string; testId?: string }[]) => (
    <ul className="flex flex-col gap-2.5">
      {items.map((r) => (
        <li key={r.href}>
          <Link href={r.href} data-testid={r.testId} className="press flex min-h-[68px] items-center gap-3 rounded-[20px] bg-surface px-[18px] py-4">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-base font-extrabold">{r.title}</span>
              <span className="text-[13px] text-muted">{r.hint}</span>
            </span>
            <span className="text-[15px] font-extrabold text-muted">{r.value}</span>
            <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted">
              <path d="m9 5 7 7-7 7" />
            </svg>
          </Link>
        </li>
      ))}
    </ul>
  );
  const heading = "text-[13px] font-bold uppercase tracking-wider text-muted";

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5 lg:max-w-3xl">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[30px] font-extrabold leading-tight tracking-tight">Самбар</h1>
        <p className="text-sm text-muted" data-testid="admin-greeting">
          {user.name} · Өнөөдөр анхаарах зүйлс.
        </p>
      </div>

      <section aria-label="Анхаарах зүйл" className="grid gap-2.5 lg:grid-cols-4">
        <div className={`flex flex-col gap-3.5 rounded-[22px] px-5 py-[18px] lg:col-span-1 ${open > 0 ? "border-[1.5px] border-ink" : "bg-surface"}`}>
          <span className="flex items-baseline justify-between">
            <span className="text-base font-bold">Маргаан</span>
            <span className="text-[28px] font-extrabold" data-testid="open-disputes">
              {open}
            </span>
          </span>
          {open > 0 && (
            <Link href="/admin/disputes" className="flex h-11 items-center justify-center rounded-full bg-brand text-[15px] font-bold text-on-brand">
              Шийдвэрлэх
            </Link>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2.5 lg:col-span-3">
          {stats.map((s) => (
            <Link key={s.href} href={s.href} className="press flex flex-col gap-1 rounded-[18px] bg-surface p-3.5">
              <span className="text-2xl font-extrabold">{s.value}</span>
              <span className="text-xs leading-snug text-muted">{s.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className={heading}>Нүүр хуудас</h2>
        {rows([
          { title: "Санал болгож буй", hint: "Нүүрний карусельд гарах бэйкериуд", value: `${featured.length} / ${MAX_FEATURED}`, href: "/admin/featured", testId: "admin-featured-link" },
        ])}
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className={heading}>Хяналт</h2>
        {rows([
          { title: "Бэйкериуд", hint: "Шалгаж зөвшөөрөх", value: queues.review, href: "/admin/bakeries" },
          { title: "Данс шалгах", hint: "Тогоочийн банкны данс", value: queues.reverify, href: "/admin/bakeries?tab=reverify" },
          { title: "Захиалга", hint: "Бүх захиалга, төлөвөөр", value: "", href: "/admin/orders", testId: "admin-orders-link" },
        ])}
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className={heading}>Мөнгө</h2>
        {rows([
          { title: "Шилжүүлэг", hint: "Тогоочид шилжүүлэх мөнгө", value: stats[1].value, href: "/admin/payouts", testId: "admin-payouts-link" },
          { title: "Буцаалт", hint: "Захиалагчид буцаах мөнгө", value: refunds.length, href: "/admin/refunds", testId: "admin-refunds-link" },
        ])}
      </section>
    </div>
  );
}
