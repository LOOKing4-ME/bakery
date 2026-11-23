import Link from "next/link";
import { redirect } from "next/navigation";
import { bakeryOrderCounts, unreadTotal } from "@/modules/custom-order";
import { BANKS, getOwnedBakery, isProfileComplete, requireUser } from "@/modules/identity";
import { getStorefrontProfile } from "@/modules/storefront";

const STATUS: Record<string, { label: string; className: string; note: string }> = {
  draft: {
    label: "Ноорог",
    className: "bg-stone-200 text-stone-800",
    note: "Хаяг, хуулийн мэдээлэл, дансаа бөглөсний дараа админ шалгаж нээнэ.",
  },
  pending: {
    label: "Шалгагдаж байна",
    className: "bg-amber-100 text-amber-900",
    note: "Админ таны мэдээллийг шалгаж байна. Батлагдмагц дэлгүүр олон нийтэд харагдана.",
  },
  approved: { label: "Нээлттэй", className: "bg-green-100 text-green-800", note: "Таны дэлгүүр олон нийтэд харагдаж байна." },
  suspended: { label: "Түр хаагдсан", className: "bg-red-100 text-red-800", note: "Дэлгэрэнгүйг админаас асууна уу." },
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

  return (
    <>
      <p className="text-sm text-stone-500">Тогоочийн самбар</p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold" data-testid="bakery-name">
          {bakery.name}
        </h1>
        <span data-testid="bakery-status" className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`}>
          {status.label}
        </span>
      </div>
      <p className="mt-1 text-sm text-stone-600">
        Хаяг: <span className="font-mono">/b/{bakery.slug}</span>
      </p>
      {saved && (
        <p role="status" data-testid="profile-saved" className="mt-6 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          Мэдээлэл хадгалагдлаа.
        </p>
      )}
      {bakery.status === "suspended" && bakery.suspendedReason ? (
        <div role="alert" data-testid="suspended-banner" className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-900">
          <p className="font-medium">Таны дэлгүүр түр хаагдсан байна. Үйлчлүүлэгчид харах боломжгүй.</p>
          <p className="mt-1 text-sm">Шалтгаан: {bakery.suspendedReason}</p>
          <p className="mt-1 text-sm">Засварласны дараа админтай холбогдоно уу.</p>
        </div>
      ) : (
        <p className="mt-6 rounded-lg border border-stone-200 bg-white p-4 text-stone-700">{status.note}</p>
      )}

      {storefront.deliveryWanted && !storefront.deliveryEnabled && (
        <Link href="/dashboard/storefront/fulfillment" data-testid="delivery-reminder" className="mt-4 block rounded-3xl bg-warn-soft p-4 text-[15px] font-bold text-warn">
          Хүргэлтийн үнэ, дүүргээ оруулна уу. Оруулах хүртэл захиалагчид хүргэлт санал болгохгүй. →
        </Link>
      )}

      <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Бэйкерийн мэдээлэл</h2>
          <Link
            href="/dashboard/bakery/profile"
            className="rounded-lg bg-amber-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-800"
          >
            {complete ? "Засах" : "Бөглөх"}
          </Link>
        </div>
        {complete ? (
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-stone-500">Данс</dt>
            <dd data-testid="bank-account">
              {BANKS[bakery.bank!]} •••• {bakery.accountLast4}
            </dd>
            <dt className="text-stone-500">Шалгалт</dt>
            <dd data-testid="bank-verified">{bakery.bankVerified ? "Баталгаажсан" : "Админ шалгаагүй"}</dd>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-stone-600">Хаяг, хуулийн мэдээлэл, дансаа бөглөнө үү.</p>
        )}
      </section>

      <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Захиалга</h2>
            <p className="mt-1 text-sm text-stone-600" data-testid="new-orders">
              {orderCounts.new > 0 ? `${orderCounts.new} шинэ хүсэлт үнийн санал хүлээж байна` : "Шинэ хүсэлт алга"}
            </p>
            {unread > 0 && (
              <p className="mt-1 text-sm font-medium text-red-700" data-testid="unread-total">
                {unread} уншаагүй мессеж
              </p>
            )}
          </div>
          <Link
            href="/dashboard/orders"
            className="rounded-lg bg-amber-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-800"
          >
            Нээх{orderCounts.new > 0 ? ` (${orderCounts.new})` : ""}
          </Link>
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Үнэлгээ</h2>
            <p className="mt-1 text-sm text-stone-600">Захиалагчдын од ба сэтгэгдэл</p>
          </div>
          <Link href="/dashboard/reviews" className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100" data-testid="reviews-link">
            Харах
          </Link>
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Орлого</h2>
            <p className="mt-1 text-sm text-stone-600">Шилжүүлэхэд бэлэн, хүлээгдэж буй мөнгө, шилжүүлгүүд</p>
          </div>
          <Link href="/dashboard/payouts" className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100" data-testid="payouts-link">
            Харах
          </Link>
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Дэлгүүрийн хуудас</h2>
            <p className="mt-1 text-sm text-stone-600">Лого, нүүр зураг, танилцуулга</p>
          </div>
          <Link
            href="/dashboard/storefront"
            className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100"
          >
            Тохируулах
          </Link>
        </div>
      </section>

      <Link href="/" className="mt-8 inline-block text-sm text-stone-600 hover:text-stone-900">
        ← Нүүр хуудас
      </Link>
    </>
  );
}
