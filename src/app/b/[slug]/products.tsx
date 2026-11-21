import type { Product } from "@prisma/client";
import Image from "next/image";
import { imageUrl } from "@/lib/images/store";
import { formatMnt } from "@/lib/money";
import { PRODUCT_ORDER_LIMITS } from "@/modules/custom-order/limits";

const MAX_QTY = PRODUCT_ORDER_LIMITS.maxQty;

/**
 * Available ready-made products. A plain GET form: the chosen quantities travel to the order page
 * (`/b/<slug>/order/products?qty.<id>=n`), which works without JavaScript and survives the login redirect.
 */
export function Products({ products, slug }: { products: Product[]; slug: string }) {
  return (
    <section aria-labelledby="products-title" className="mt-6">
      <h2 id="products-title" className="font-semibold">
        Бэлэн бүтээгдэхүүн
      </h2>
      <form action={`/b/${slug}/order/products`} method="get" data-testid="products-form">
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {products.map((p) => (
            <li key={p.id} data-testid="product-card" className="flex gap-3 rounded-lg border border-stone-200 bg-white p-3">
              <div className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-stone-100">
                {p.imageKeys[0] ? (
                  <Image src={imageUrl(p.imageKeys[0])} alt={p.name} fill unoptimized className="object-cover" />
                ) : (
                  <span className="flex size-full items-center justify-center text-2xl text-stone-300" aria-hidden>
                    🍰
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{p.name}</p>
                {p.description && <p className="mt-0.5 line-clamp-2 text-sm text-stone-600">{p.description}</p>}
                <p className="mt-1 font-semibold">{formatMnt(p.price)}</p>
                <p className="text-xs text-stone-500">
                  {p.leadDays > 0 ? `${p.leadDays} хоногийн өмнө захиална` : "Өдөртөө бэлэн"}
                </p>
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <span className="text-stone-600">Тоо</span>
                  <select
                    name={`qty.${p.id}`}
                    defaultValue="0"
                    aria-label={`${p.name}: тоо ширхэг`}
                    className="rounded-lg border border-stone-300 bg-white px-2 py-1"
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
        <button
          type="submit"
          className="mt-3 w-full rounded-lg bg-amber-700 px-4 py-2.5 font-medium text-white hover:bg-amber-800 sm:w-auto"
        >
          Бүтээгдэхүүн захиалах
        </button>
      </form>
    </section>
  );
}
