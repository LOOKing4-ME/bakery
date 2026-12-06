import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { imageUrl } from "@/lib/images/store";
import { getOwnedBakery, requireRole } from "@/modules/identity";
import { getStorefrontProfile, hiddenImageKeys } from "@/modules/storefront";
import { BrandImageForm } from "./brand-image-form";
import { IntroForm } from "./intro-form";

export const metadata = { title: "Дэлгүүрийн хуудас" };

export default async function StorefrontSettingsPage() {
  const user = await requireRole("baker");
  const bakery = (await getOwnedBakery(user.id))!;
  const [profile, hidden] = await Promise.all([getStorefrontProfile(bakery.id), hiddenImageKeys(bakery.id)]);

  return (
    <div>
      <PageHeader title="Дэлгүүрийн хуудас" back={{ href: "/dashboard", label: "Самбар руу буцах" }} />
      <p className="mb-8 mt-1 text-[15px] text-muted">
        Үйлчлүүлэгчид <span className="font-mono">/b/{bakery.slug}</span> хаягаар таны хуудсыг харна. Админ батласны дараа нийтэд нээгдэнэ.
      </p>
      <Link
        href={`/b/${bakery.slug}`}
        className="-mt-4 mb-6 inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-4 py-2 text-center font-bold text-brand"
      >
        Хуудсаа харах →
      </Link>

      <section className="mb-3.5 flex items-center justify-between gap-3 rounded-3xl bg-surface p-4 shadow-card">
        <div>
          <h2 className="text-lg font-extrabold">Өөрийн торт бүтээх</h2>
          <p className="mt-1 text-sm text-muted">Хэлбэр, хэмжээ, амт, үнэ, захиалгын хугацаа</p>
        </div>
        <Link
          href="/dashboard/storefront/cake"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-4 py-2 text-center font-bold text-brand"
        >
          Үнэ тохируулах
        </Link>
      </section>

      <section className="mb-3.5 flex items-center justify-between gap-3 rounded-3xl bg-surface p-4 shadow-card">
        <div>
          <h2 className="text-lg font-extrabold">Портфолио</h2>
          <p className="mt-1 text-sm text-muted">Өмнө хийсэн ажлын зураг</p>
        </div>
        <Link
          href="/dashboard/storefront/portfolio"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-4 py-2 text-center font-bold text-brand"
        >
          Зураг оруулах
        </Link>
      </section>

      <section className="mb-3.5 flex items-center justify-between gap-3 rounded-3xl bg-surface p-4 shadow-card">
        <div>
          <h2 className="text-lg font-extrabold">Бэлэн бүтээгдэхүүн</h2>
          <p className="mt-1 text-sm text-muted">Тогтмол үнэтэй торт, боов, талх</p>
        </div>
        <Link
          href="/dashboard/storefront/products"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-4 py-2 text-center font-bold text-brand"
        >
          Бүтээгдэхүүн
        </Link>
      </section>

      <section className="mb-3.5 flex items-center justify-between gap-3 rounded-3xl bg-surface p-4 shadow-card">
        <div>
          <h2 className="text-lg font-extrabold">Хүргэлт ба урьдчилгаа</h2>
          <p className="mt-1 text-sm text-muted">Хүргэлтийн төлбөр, дүүргүүд, урьдчилгааны хувь</p>
        </div>
        <Link
          href="/dashboard/storefront/fulfillment"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-tint px-4 py-2 text-center font-bold text-brand"
        >
          Хүргэлт
        </Link>
      </section>

      <section className="space-y-6 rounded-3xl bg-surface shadow-card p-4">
        <h2 className="text-lg font-extrabold">Лого ба нүүр зураг</h2>
        <BrandImageForm
          kind="logo"
          label="Лого"
          url={profile.logoKey ? imageUrl(profile.logoKey) : null}
          hidden={Boolean(profile.logoKey && hidden.has(profile.logoKey))}
        />
        <BrandImageForm
          kind="cover"
          label="Нүүр зураг"
          url={profile.coverKey ? imageUrl(profile.coverKey) : null}
          hidden={Boolean(profile.coverKey && hidden.has(profile.coverKey))}
        />
      </section>

      <section className="mt-6 rounded-3xl bg-surface shadow-card p-4">
        <h2 className="mb-4 text-lg font-extrabold">Танилцуулга</h2>
        <IntroForm
          defaults={{
            about: profile.about,
            hours: profile.hours,
            district: profile.district ?? "",
            eventTypes: profile.eventTypes,
          }}
        />
      </section>
    </div>
  );
}
