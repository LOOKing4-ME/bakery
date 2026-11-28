import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { imageUrl } from "@/lib/images/store";
import { getCurrentUser } from "@/modules/identity";
import { getBakeryForViewer, listProducts } from "@/modules/storefront";
import { PRODUCT_ORDER_LIMITS } from "@/modules/custom-order/limits";
import { AddToOrder } from "./add-to-order";

type Props = { params: Promise<{ slug: string; id: string }> };

async function load({ slug, id }: { slug: string; id: string }) {
  const viewer = await getCurrentUser();
  const found = await getBakeryForViewer(slug, viewer && { bakeryId: viewer.bakeryId, isAdmin: viewer.roles.includes("admin") });
  if (!found) return null;
  // Only an available product of this very bakery, with hidden photos already left out.
  const product = (await listProducts(found.bakery.id, { availableOnly: true })).find((p) => p.id === id);
  return product ? { bakery: found.bakery, product } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load(await params);
  return { title: found ? `${found.product.name} · ${found.bakery.name}` : "Олдсонгүй" };
}

/** One ready-made product (SPEC-design-v2.md): a big photo, what it is, how early to order, and how many. */
export default async function ProductPage({ params }: Props) {
  const found = await load(await params);
  if (!found) notFound();
  const { bakery, product: p } = found;
  return (
    <main className="mx-auto max-w-md px-4 pb-44 pt-4">
      <Link href={`/b/${bakery.slug}`} data-back="" aria-label={`${bakery.name} руу буцах`} className="flex size-11 items-center justify-center rounded-full border border-line bg-field">
        <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </Link>

      <div className="relative mt-6 h-[260px] overflow-hidden rounded-[1.75rem] bg-surface">
        {p.imageKeys[0] ? (
          <Image src={imageUrl(p.imageKeys[0])} alt={p.name} fill priority unoptimized className="object-cover" />
        ) : (
          <span aria-hidden className="flex size-full items-center justify-center text-7xl font-extrabold text-brand">
            {p.name.slice(0, 1)}
          </span>
        )}
      </div>

      <h1 className="mt-7 text-[28px] font-extrabold leading-tight tracking-tight [overflow-wrap:anywhere]" data-testid="product-title">
        {p.name}
      </h1>
      <p className="mt-1 text-sm text-muted">{bakery.name}</p>
      {p.description && <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink [overflow-wrap:anywhere]">{p.description}</p>}
      <p className="mt-3 flex items-center gap-2 text-sm text-muted">
        <svg aria-hidden viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
        {p.leadDays > 0 ? `${p.leadDays} хоногийн өмнө захиална` : "Өдөртөө бэлэн"}
      </p>

      <AddToOrder slug={bakery.slug} productId={p.id} name={p.name} price={p.price} max={PRODUCT_ORDER_LIMITS.maxQty} />
    </main>
  );
}
