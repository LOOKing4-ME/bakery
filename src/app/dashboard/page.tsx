import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClass, cardClass } from "@/components/ui/styles";
import { imageUrl } from "@/lib/images/store";
import { bakeryOrderCounts, listBakeryOrders, unreadTotal } from "@/modules/custom-order";
import { BANKS, getOwnedBakery, isProfileComplete, requireUser } from "@/modules/identity";
import { getStorefrontProfile } from "@/modules/storefront";

const STATUS: Record<string, { label: string; className: string; note: string }> = {
  draft: {
    label: "Ноорог",
    className: "bg-field text-muted",
    note: "Хаяг, хуулийн мэдээлэл, дансаа бөглөсний дараа админ шалгаж нээнэ.",
  },
  pending: {
    label: "Шалгагдаж байна",
    className: "bg-warn-soft text-warn",
    note: "Админ таны мэдээллийг шалгаж байна. Батлагдмагц дэлгүүр олон нийтэд харагдана.",
  },
  approved: {
    label: "Нээлттэй",
    className: "bg-success-soft text-success",
    note: "Таны дэлгүүр олон нийтэд харагдаж байна.",
  },
  suspended: {
    label: "Түр хаагдсан",
    className: "bg-danger-soft text-danger",
    note: "Дэлгэрэнгүйг админаас асууна уу.",
  },
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const user = await requireUser();
  // Customers come here to open their bakery.
  if (!user.bakeryId) redirect("/dashboard/bakery/new");

  const bakery = await getOwnedBakery(user.id);
  if (!bakery) redirect("/dashboard/bakery/new");
  const orderCounts = await bakeryOrderCounts(bakery.id);
  const unread = await unreadTotal(user.id, { bakeryId: bakery.id });
  const storefront = await getStorefrontProfile(bakery.id);
  const status = STATUS[bakery.status];
  const complete = isProfileComplete(bakery);

  const requests = orderCounts.new > 0 ? (await listBakeryOrders(bakery.id, "new", new Date(), user.id)).slice(0, 2) : [];

  return (
    <>
      <div className="flex items-center gap-3 pt-6">
        <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface text-lg font-extrabold">
          {storefront.logoKey ? (
            <Image src={imageUrl(storefront.logoKey)} alt="" fill unoptimized className="object-cover" />
          ) : (
            <span aria-hidden>{bakery.name.slice(0, 1)}</span>
          )}
        </span>
        <h1 className="min-w-0 flex-1 text-[26px] font-extrabold leading-tight tracking-tight [overflow-wrap:anywhere]" data-testid="bakery-name">
          {bakery.name}
        </h1>
        <span
          data-testid="bakery-status"
          className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-sm font-bold ${status.className}`}
        >
          <span aria-hidden className="size-2 rounded-full bg-current" />
          {status.label}
        </span>
      </div>
      <p className="mt-2 text-sm text-muted">
        Хаяг: <span className="font-mono">/b/{bakery.slug}</span>
      </p>
      {saved && (
        <p role="status" data-testid="profile-saved" className="mt-4 rounded-2xl bg-success-soft px-4 py-3 text-[15px] font-bold text-success">
          Мэдээлэл хадгалагдлаа.
        </p>
      )}
      {bakery.status === "suspended" && bakery.suspendedReason ? (
        <div role="alert" data-testid="suspended-banner" className="mt-4 rounded-3xl bg-danger-soft p-4 text-danger">
          <p className="font-extrabold">Таны дэлгүүр түр хаагдсан байна. Үйлчлүүлэгчид харах боломжгүй.</p>
          <p className="mt-1 text-[15px]">Шалтгаан: {bakery.suspendedReason}</p>
          <p className="mt-1 text-[15px]">Засварласны дараа админтай холбогдоно уу.</p>
        </div>
      ) : (
        bakery.status !== "approved" && <p className="mt-4 rounded-3xl bg-field p-4 text-[15px]">{status.note}</p>
      )}

      <section aria-labelledby="orders-title" className="mt-6">
        <h2 id="orders-title" className="sr-only">
          Захиалга
        </h2>
        <div className="rounded-[1.75rem] border-[1.5px] border-ink p-6">
          <p className="text-5xl font-extrabold leading-none tracking-tight">{orderCounts.new}</p>
          <p className="mt-2 text-[17px] font-bold" data-testid="new-orders">
            {orderCounts.new > 0 ? `${orderCounts.new} шинэ хүсэлт үнийн санал хүлээж байна` : "Шинэ хүсэлт алга"}
          </p>
          {requests[0] && (
            <p className="mt-1 text-sm text-muted">
              Хамгийн эртийнх: {requests[0].customerName} · {requests[0].eventDate.toISOString().slice(0, 10)}
            </p>
          )}
          <Link
            href={requests[0] ? `/dashboard/orders/${requests[0].code}` : "/dashboard/orders"}
            className={buttonClass("primary", "mt-5 h-[52px] w-full")}
          >
            {requests[0] ? (requests[0].kind === "custom" ? "Хариулж эхлэх" : "Харах") : "Захиалгууд"}
          </Link>
        </div>

        <ul className="mt-3 grid grid-cols-2 gap-3">
          {(
            [
              ["making", "Хийж буй", orderCounts.making],
              ["ready", "Бэлэн", orderCounts.ready],
            ] as const
          ).map(([tab, label, n]) => (
            <li key={tab}>
              <Link href={`/dashboard/orders?tab=${tab}`} className={`press block px-5 py-[18px] ${cardClass}`}>
                <span className="block text-[26px] font-extrabold leading-none">{n}</span>
                <span className="mt-1 block text-sm text-muted">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-center justify-between gap-3">
          {unread > 0 ? (
            <p className="text-[15px] font-bold text-danger" data-testid="unread-total">
              {unread} уншаагүй мессеж
            </p>
          ) : (
            <span />
          )}
          <Link href="/dashboard/orders" className="inline-flex min-h-11 items-center font-bold text-brand">
            Бүгд
          </Link>
        </div>
      </section>

      {storefront.deliveryWanted && !storefront.deliveryEnabled && (
        <Link
          href="/dashboard/storefront/fulfillment"
          data-testid="delivery-reminder"
          className="mt-4 block rounded-3xl bg-warn-soft p-4 text-[15px] font-bold text-warn"
        >
          Хүргэлтийн үнэ, дүүргээ оруулна уу. Оруулах хүртэл захиалагчид хүргэлт санал болгохгүй. →
        </Link>
      )}

      <section className={`mt-6 p-4 ${cardClass}`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">Бэйкерийн мэдээлэл</h2>
          <Link href="/dashboard/bakery/profile" className={buttonClass(complete ? "soft" : "primary")}>
            {complete ? "Засах" : "Бөглөх"}
          </Link>
        </div>
        {complete ? (
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
            <dt className="text-muted">Данс</dt>
            <dd data-testid="bank-account">
              {BANKS[bakery.bank!]} •••• {bakery.accountLast4}
            </dd>
            <dt className="text-muted">Шалгалт</dt>
            <dd data-testid="bank-verified">{bakery.bankVerified ? "Баталгаажсан" : "Админ шалгаагүй"}</dd>
          </dl>
        ) : (
          <p className="mt-2 text-[15px] text-muted">Хаяг, хуулийн мэдээлэл, дансаа бөглөнө үү.</p>
        )}
      </section>

      <nav aria-label="Тохиргоо" className="mt-4">
        <ul className="divide-y divide-line border-b border-line">
          {[
            { href: "/dashboard/storefront/products", label: "Бүтээгдэхүүн" },
            {
              href: "/dashboard/storefront/pricing",
              label: "Торт, сонголт, үнэ",
            },
            {
              href: "/dashboard/payouts",
              label: "Орлого, шилжүүлэг",
              testId: "payouts-link",
            },
            {
              href: "/dashboard/reviews",
              label: "Үнэлгээ",
              testId: "reviews-link",
            },
            {
              href: "/dashboard/storefront",
              label: "Дэлгүүрийн тохиргоо",
              testId: "storefront-link",
            },
            { href: `/b/${bakery.slug}`, label: "Дэлгүүрийн хуудсаа харах" },
          ].map((l) => (
            <li key={l.href}>
              <Link href={l.href} data-testid={l.testId} className="flex min-h-[58px] items-center justify-between gap-3 text-[17px] font-bold">
                {l.label}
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
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
