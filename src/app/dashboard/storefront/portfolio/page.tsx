import Image from "next/image";
import Link from "next/link";
import { imageUrl } from "@/lib/images/store";
import { requireRole } from "@/modules/identity";
import { PORTFOLIO_LIMIT, deletePortfolioAction, hiddenImageKeys, listPortfolio } from "@/modules/storefront";
import { HiddenBadge } from "../hidden-badge";
import { AddPortfolioForm, EditPortfolioForm } from "./portfolio-forms";

export const metadata = { title: "Портфолио" };

export default async function PortfolioPage() {
  const user = await requireRole("baker");
  const [items, hidden] = await Promise.all([listPortfolio(user.bakeryId!), hiddenImageKeys(user.bakeryId!)]);

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dashboard/storefront" className="text-sm text-stone-500 hover:text-stone-800">
        ← Дэлгүүрийн хуудас
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Портфолио</h1>
      <p className="mt-2 mb-6 text-stone-600">
        Өмнө хийсэн тортныхоо зургийг оруулаарай. Үйлчлүүлэгчид арга хэмжээгээр шүүж харна. ({items.length}/{PORTFOLIO_LIMIT})
      </p>

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">Шинэ зураг</h2>
        <AddPortfolioForm full={items.length >= PORTFOLIO_LIMIT} />
      </section>

      <ul className="mt-6 space-y-4">
        {items.map((p) => (
          <li key={p.id} data-testid="portfolio-item" className="grid gap-3 rounded-lg border border-stone-200 bg-white p-3 sm:grid-cols-[160px_1fr]">
            <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-stone-100 sm:w-40">
              {hidden.has(p.imageKey) ? (
                <HiddenBadge className="absolute inset-0" />
              ) : (
                <Image src={imageUrl(p.imageKey)} alt={p.caption || "Портфолио зураг"} fill unoptimized className="object-cover" />
              )}
            </div>
            <div>
              <EditPortfolioForm
                id={p.id}
                meta={{
                  eventType: p.eventType,
                  caption: p.caption,
                  sizeLabel: p.sizeLabel ?? "",
                  approxPrice: p.approxPrice?.toString() ?? "",
                }}
              />
              <form action={deletePortfolioAction} className="mt-2">
                <input type="hidden" name="id" value={p.id} />
                <button type="submit" className="text-sm text-stone-500 hover:text-red-700">
                  Устгах
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
