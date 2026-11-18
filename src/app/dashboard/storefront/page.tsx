import Link from "next/link";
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
    <div className="mx-auto max-w-xl">
      <Link href="/dashboard" className="text-sm text-stone-500 hover:text-stone-800">
        ← Самбар
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Дэлгүүрийн хуудас</h1>
      <p className="mt-2 mb-8 text-stone-600">
        Үйлчлүүлэгчид <span className="font-mono">/b/{bakery.slug}</span> хаягаар таны хуудсыг харна. Админ батласны дараа нийтэд нээгдэнэ.
      </p>
      <Link
        href={`/b/${bakery.slug}`}
        className="-mt-4 mb-8 inline-block rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100"
      >
        Хуудсаа харах →
      </Link>

      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Custom тортын үнэ</h2>
          <p className="mt-1 text-sm text-stone-600">Хэмжээ, нэмэлт, захиалгын хугацаа</p>
        </div>
        <Link
          href="/dashboard/storefront/pricing"
          className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100"
        >
          Үнэ тохируулах
        </Link>
      </section>

      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Портфолио</h2>
          <p className="mt-1 text-sm text-stone-600">Өмнө хийсэн ажлын зураг</p>
        </div>
        <Link
          href="/dashboard/storefront/portfolio"
          className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100"
        >
          Зураг оруулах
        </Link>
      </section>

      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Бэлэн бүтээгдэхүүн</h2>
          <p className="mt-1 text-sm text-stone-600">Тогтмол үнэтэй торт, боов, талх</p>
        </div>
        <Link
          href="/dashboard/storefront/products"
          className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100"
        >
          Бүтээгдэхүүн
        </Link>
      </section>

      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white p-4">
        <div>
          <h2 className="font-semibold">Хүргэлт ба урьдчилгаа</h2>
          <p className="mt-1 text-sm text-stone-600">Хүргэлтийн төлбөр, дүүргүүд, урьдчилгааны хувь</p>
        </div>
        <Link
          href="/dashboard/storefront/fulfillment"
          className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100"
        >
          Хүргэлт
        </Link>
      </section>

      <section className="space-y-6 rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Лого ба нүүр зураг</h2>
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

      <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-4 font-semibold">Танилцуулга</h2>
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
