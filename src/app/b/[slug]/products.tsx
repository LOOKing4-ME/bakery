import type { Product } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { imageUrl } from "@/lib/images/store";
import { formatMnt } from "@/lib/money";

/** Available ready-made products, one row each (SPEC-design-v2.md); a row opens the product to choose how many. */
export function Products({ products, slug }: { products: Product[]; slug: string }) {
  return (
    <section aria-labelledby="products-title" className="mt-8">
      <h2 id="products-title" className="mb-1 text-[13px] font-bold uppercase tracking-wider text-muted">
        Бэлэн бүтээгдэхүүн
      </h2>
      <ul>
        {products.map((p) => (
          <li key={p.id} data-testid="product-card" className="border-b border-line last:border-b-0">
            <Link href={`/b/${slug}/p/${p.id}`} className="press flex items-center gap-4 py-3">
              <span className="relative size-[72px] shrink-0 overflow-hidden rounded-[1.125rem] bg-surface">
                {p.imageKeys[0] ? (
                  <Image src={imageUrl(p.imageKeys[0])} alt="" fill unoptimized className="object-cover" />
                ) : (
                  <span aria-hidden className="flex size-full items-center justify-center text-3xl font-extrabold text-brand">
                    {p.name.slice(0, 1)}
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold leading-snug [overflow-wrap:anywhere]">{p.name}</span>
                <span className="block text-sm text-muted">{p.leadDays > 0 ? `${p.leadDays} хоногийн өмнө захиална` : "Өдөртөө бэлэн"}</span>
              </span>
              <span className="shrink-0 text-[15px] font-bold">{formatMnt(p.price)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
