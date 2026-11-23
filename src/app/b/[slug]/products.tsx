import type { Product } from "@prisma/client";
import Image from "next/image";
import { cardClass } from "@/components/ui/styles";
import { imageUrl } from "@/lib/images/store";
import { formatMnt } from "@/lib/money";
import { PRODUCT_ORDER_LIMITS } from "@/modules/custom-order/limits";

export const PRODUCTS_FORM_ID = "products-form";

const MAX_QTY = PRODUCT_ORDER_LIMITS.maxQty;

/**
 * Available ready-made products. A plain GET form: the chosen quantities travel to the order page
 * (`/b/<slug>/order/products?qty.<id>=n`), which works without JavaScript and survives the login redirect.
 */
export function Products({ products, slug }: { products: Product[]; slug: string }) {
  return (
    <section aria-labelledby="products-title" className="mt-6">
      <h2 id="products-title" className="text-xl font-extrabold">
        Бэлэн бүтээгдэхүүн
      </h2>
      <form id={PRODUCTS_FORM_ID} action={`/b/${slug}/order/products`} method="get" data-testid="products-form">
        <ul className="mt-3 grid grid-cols-2 gap-3.5">
          {products.map((p) => (
            <li key={p.id} data-testid="product-card" className={`flex min-w-0 flex-col overflow-hidden ${cardClass}`}>
              <div className="relative h-[138px] bg-tint">
                {p.imageKeys[0] ? (
                  <Image src={imageUrl(p.imageKeys[0])} alt={p.name} fill unoptimized className="object-cover" />
                ) : (
                  <span className="flex size-full items-center justify-center text-5xl font-extrabold text-brand" aria-hidden>
                    {p.name.slice(0, 1)}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-3">
                <p className="text-[15px] font-bold leading-snug [overflow-wrap:anywhere]">{p.name}</p>
                {p.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted [overflow-wrap:anywhere]">{p.description}</p>}
                <p className="mt-1 font-extrabold text-brand">{formatMnt(p.price)}</p>
                <p className="text-xs text-muted">{p.leadDays > 0 ? `${p.leadDays} хоногийн өмнө захиална` : "Өдөртөө бэлэн"}</p>
                <label className="mt-auto flex items-center gap-2 pt-2 text-sm">
                  <span className="text-muted">Тоо</span>
                  <select
                    name={`qty.${p.id}`}
                    defaultValue="0"
                    aria-label={`${p.name}: тоо ширхэг`}
                    className="min-h-11 min-w-0 flex-1 rounded-2xl bg-field px-3 text-base font-bold"
                  >
                    {Array.from({ length: MAX_QTY + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </li>
          ))}
        </ul>
        {/* Submitted by the page's fixed "Бүтээгдэхүүн захиалах" button. */}
      </form>
    </section>
  );
}
