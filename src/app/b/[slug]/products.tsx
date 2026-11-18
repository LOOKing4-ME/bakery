import type { Product } from "@prisma/client";
import Image from "next/image";
import { imageUrl } from "@/lib/images/store";
import { formatMnt } from "@/lib/money";

/** Available ready-made products. Ordering opens with the custom-order module. */
export function Products({ products }: { products: Product[] }) {
  return (
    <section aria-labelledby="products-title" className="mt-6">
      <h2 id="products-title" className="font-semibold">
        Бэлэн бүтээгдэхүүн
      </h2>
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
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
