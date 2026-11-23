import Image from "next/image";
import { PageHeader } from "@/components/ui/page-header";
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
    <div>
      <PageHeader title="Бэлэн бүтээгдэхүүн" back={{ href: "/dashboard/storefront", label: "Дэлгүүрийн хуудас руу буцах" }} />
      <p className="mb-5 mt-1 text-[15px] text-muted">
        Тогтмол үнэтэй торт, боов, талх. «Захиалах боломжтой» нь асаалттай бүтээгдэхүүн л нийтэд харагдана. ({products.length}/
        {PRODUCT_LIMITS.products})
      </p>

      <section className="rounded-3xl bg-surface shadow-card p-4">
        <h2 className="mb-3 text-lg font-extrabold">Шинэ бүтээгдэхүүн</h2>
        <AddProductForm full={products.length >= PRODUCT_LIMITS.products} />
      </section>

      <ul className="mt-6 space-y-4">
        {products.map((p) => (
          <li key={p.id} data-testid="product-item" className="space-y-3 rounded-3xl bg-surface shadow-card p-3">
            {p.imageKeys.length > 0 && (
              <div className="flex flex-wrap gap-4 pt-2">
                {p.imageKeys.map((key) => (
                  <div key={key} className="relative">
                    <div className="relative size-20 overflow-hidden rounded-2xl bg-field">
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
                        className="absolute -right-3 -top-3 flex size-9 items-center justify-center rounded-full bg-surface text-sm font-extrabold text-danger shadow-card"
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
              <button type="submit" className="min-h-11 text-[15px] font-bold text-danger">
                Бүтээгдэхүүн устгах
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
