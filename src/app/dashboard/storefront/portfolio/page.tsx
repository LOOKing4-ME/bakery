import Image from "next/image";
import { PageHeader } from "@/components/ui/page-header";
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
    <div>
      <PageHeader title="Портфолио" back={{ href: "/dashboard/storefront", label: "Дэлгүүрийн хуудас руу буцах" }} />
      <p className="mb-5 mt-1 text-[15px] text-muted">
        Өмнө хийсэн тортныхоо зургийг оруулаарай. Үйлчлүүлэгчид арга хэмжээгээр шүүж харна. ({items.length}/{PORTFOLIO_LIMIT})
      </p>

      <section className="rounded-3xl bg-surface shadow-card p-4">
        <h2 className="mb-3 text-lg font-extrabold">Шинэ зураг</h2>
        <AddPortfolioForm full={items.length >= PORTFOLIO_LIMIT} />
      </section>

      <ul className="mt-6 space-y-4">
        {items.map((p) => (
          <li key={p.id} data-testid="portfolio-item" className="grid gap-3 rounded-3xl bg-surface shadow-card p-3 ">
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-field ">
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
                <button type="submit" className="min-h-11 text-[15px] font-bold text-danger">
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
