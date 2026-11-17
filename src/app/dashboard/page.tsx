import Link from "next/link";
import { redirect } from "next/navigation";
import { getOwnedBakery, requireUser } from "@/modules/identity";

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

export default async function DashboardPage() {
  const user = await requireUser();
  // Customers come here to open their bakery.
  if (!user.bakeryId) redirect("/dashboard/bakery/new");

  const bakery = await getOwnedBakery(user.id);
  if (!bakery) redirect("/dashboard/bakery/new");
  const status = STATUS[bakery.status];

  return (
    <>
      <p className="text-sm text-stone-500">Боовчны самбар</p>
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
      <p className="mt-6 rounded-lg border border-stone-200 bg-white p-4 text-stone-700">{status.note}</p>
      <Link href="/" className="mt-8 inline-block text-sm text-stone-600 hover:text-stone-900">
        ← Нүүр хуудас
      </Link>
    </>
  );
}
