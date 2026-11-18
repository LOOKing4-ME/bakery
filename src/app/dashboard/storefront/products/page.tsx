import Image from "next/image";
import Link from "next/link";
import { imageUrl } from "@/lib/images/store";
import { requireRole } from "@/modules/identity";
import { PRODUCT_LIMITS, deleteProductAction, hiddenImageKeys, listProducts, removeProductImageAction } from "@/modules/storefront";
import { HiddenBadge } from "../hidden-badge";
import { AddImagesForm, AddProductForm, EditProductForm } from "./product-forms";

export const metadata = { title: "Бэлэн бүтээгдэхүүн" };

export default async function ProductsPage() {
  const user = await requireRole("baker");
  const [products, hidden] = await Promise.all([listProducts(user.bakeryId!), hiddenImageKeys(user.bakeryId!)]);

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/dashboard/storefront" className="text-sm text-stone-500 hover:text-stone-800">
        ← Дэлгүүрийн хуудас
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Бэлэн бүтээгдэхүүн</h1>
      <p className="mt-2 mb-6 text-stone-600">
        Тогтмол үнэтэй торт, боов, талх. «Захиалах боломжтой» нь асаалттай бүтээгдэхүүн л нийтэд харагдана. ({products.length}/
        {PRODUCT_LIMITS.products})
      </p>

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">Шинэ бүтээгдэхүүн</h2>
        <AddProductForm full={products.length >= PRODUCT_LIMITS.products} />
      </section>

      <ul className="mt-6 space-y-4">
        {products.map((p) => (
          <li key={p.id} data-testid="product-item" className="space-y-3 rounded-lg border border-stone-200 bg-white p-3">
            {p.imageKeys.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {p.imageKeys.map((key) => (
                  <div key={key} className="relative">
                    <div className="relative size-20 overflow-hidden rounded-lg bg-stone-100">
                      {hidden.has(key) ? (
                        <HiddenBadge className="absolute inset-0" />
                      ) : (
                        <Image src={imageUrl(key)} alt={p.name} fill unoptimized className="object-cover" />
                      )}
                    </div>
                    <form action={removeProductImageAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="key" value={key} />
                      <button
                        type="submit"
                        aria-label="Зураг устгах"
                        className="absolute -top-2 -right-2 size-6 rounded-full bg-white text-xs shadow ring-1 ring-stone-300 hover:text-red-700"
                      >
                        ✕
                      </button>
                    </form>
                  </div>
                ))}
              </div>
            )}
            <AddImagesForm id={p.id} remaining={PRODUCT_LIMITS.imagesPerProduct - p.imageKeys.length} />
            <EditProductForm
              id={p.id}
              v={{
                name: p.name,
                description: p.description,
                price: String(p.price),
                leadDays: String(p.leadDays),
                available: p.available,
              }}
            />
            <form action={deleteProductAction}>
              <input type="hidden" name="id" value={p.id} />
              <button type="submit" className="text-sm text-stone-500 hover:text-red-700">
                Бүтээгдэхүүн устгах
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
