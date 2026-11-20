import type { District, EventType } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { imageUrl } from "@/lib/images/store";
import { formatMnt } from "@/lib/money";
import { getCurrentUser, logoutAction } from "@/modules/identity";
import { DISTRICTS, EVENT_TYPES, listBakeries } from "@/modules/storefront";

type Props = { searchParams: Promise<{ district?: string; event?: string; page?: string }> };

// hasOwn, not `in`: query values like "toString" must not reach the database query.
const pick = <K extends string>(map: Record<K, string>, v?: string): K | undefined =>
  v && Object.hasOwn(map, v) ? (v as K) : undefined;

function pageHref(filter: { district?: string; event?: string }, page: number) {
  const q = new URLSearchParams();
  if (filter.district) q.set("district", filter.district);
  if (filter.event) q.set("event", filter.event);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `/?${s}` : "/";
}

export default async function Home({ searchParams }: Props) {
  const params = await searchParams;
  const district = pick<District>(DISTRICTS, params.district);
  const event = pick<EventType>(EVENT_TYPES, params.event);
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [user, result] = await Promise.all([getCurrentUser(), listBakeries({ district, eventType: event, page })]);
  const filtered = Boolean(district || event);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-10 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-lg font-semibold">
          Бэйкерийн захиалга
        </Link>
        {user ? (
          <form action={logoutAction} className="flex flex-wrap items-center justify-end gap-3 text-sm">
            <Link href="/orders" className="rounded-lg px-3 py-1.5 font-medium text-amber-800 hover:bg-amber-50">
              Миний захиалга
            </Link>
            <Link href="/dashboard" className="rounded-lg px-3 py-1.5 font-medium text-amber-800 hover:bg-amber-50">
              {user.bakeryId ? "Миний бэйкери" : "Бэйкери нээх"}
            </Link>
            <span data-testid="current-user">{user.name}</span>
            <button type="submit" className="rounded-lg border border-stone-300 px-3 py-1.5 hover:bg-stone-100">
              Гарах
            </button>
          </form>
        ) : (
          <nav className="flex gap-3 text-sm">
            <Link href="/login" className="rounded-lg px-3 py-1.5 hover:bg-stone-100">
              Нэвтрэх
            </Link>
            <Link href="/register" className="rounded-lg bg-amber-700 px-3 py-1.5 text-white hover:bg-amber-800">
              Бүртгүүлэх
            </Link>
          </nav>
        )}
      </header>

      <h1 className="text-3xl font-semibold">Арга хэмжээндээ тохирсон тортоо захиалаарай</h1>
      <p className="mt-2 text-stone-600">Улаанбаатарын тогоочдоос сонгож, тортныхоо үнийг шууд тооцоолоорой.</p>

      {/* A plain GET form: filters work without JavaScript and the URL can be shared. */}
      <form method="get" action="/" className="mt-6 flex flex-wrap items-end gap-3" aria-label="Шүүлтүүр">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Дүүрэг</span>
          <select name="district" defaultValue={district ?? ""} className="rounded-lg border border-stone-300 bg-white px-3 py-2">
            <option value="">Бүх дүүрэг</option>
            {Object.entries(DISTRICTS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Арга хэмжээ</span>
          <select name="event" defaultValue={event ?? ""} className="rounded-lg border border-stone-300 bg-white px-3 py-2">
            <option value="">Бүгд</option>
            {Object.entries(EVENT_TYPES).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-lg bg-amber-700 px-4 py-2 font-medium text-white hover:bg-amber-800">
          Шүүх
        </button>
        {filtered && (
          <Link href="/" className="px-2 py-2 text-sm text-stone-600 hover:text-stone-900">
            Цэвэрлэх
          </Link>
        )}
      </form>

      <p className="mt-6 text-sm text-stone-600" data-testid="result-count">
        {result.total} бэйкери
      </p>

      {result.items.length === 0 ? (
        <p className="mt-4 rounded-lg bg-stone-100 p-6 text-center text-stone-600">
          {filtered ? "Энэ шүүлтүүрт тохирох бэйкери одоогоор алга." : "Тогоочид удахгүй энд дэлгүүрээ нээнэ."}
        </p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {result.items.map((b) => (
            <li key={b.slug}>
              <Link
                href={`/b/${b.slug}`}
                data-testid="bakery-card"
                className="flex gap-3 rounded-lg border border-stone-200 bg-white p-3 hover:border-amber-600"
              >
                <div className="relative size-16 shrink-0 overflow-hidden rounded-full bg-amber-100">
                  {b.logoKey ? (
                    <Image src={imageUrl(b.logoKey)} alt="" fill unoptimized className="object-cover" />
                  ) : (
                    <span className="flex size-full items-center justify-center text-xl font-semibold text-amber-800">
                      {b.name.slice(0, 1)}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-medium">{b.name}</p>
                  {b.district && <p className="text-sm text-stone-600">{DISTRICTS[b.district]}</p>}
                  {b.minBasePrice !== null && (
                    <p className="text-sm">
                      Суурь үнэ <span className="font-medium">{formatMnt(b.minBasePrice)}</span>-өөс
                    </p>
                  )}
                  {b.eventTypes.length > 0 && (
                    <p className="mt-1 truncate text-xs text-amber-900">
                      {b.eventTypes
                        .slice(0, 3)
                        .map((e) => EVENT_TYPES[e])
                        .join(" · ")}
                    </p>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {result.pageCount > 1 && (
        <nav aria-label="Хуудаслалт" className="mt-6 flex items-center justify-center gap-4 text-sm">
          {result.page > 1 ? (
            <Link href={pageHref({ district, event }, result.page - 1)} className="rounded-lg border border-stone-300 px-3 py-1.5">
              ← Өмнөх
            </Link>
          ) : (
            <span className="px-3 py-1.5 text-stone-400">← Өмнөх</span>
          )}
          <span>
            {result.page} / {result.pageCount}
          </span>
          {result.page < result.pageCount ? (
            <Link href={pageHref({ district, event }, result.page + 1)} className="rounded-lg border border-stone-300 px-3 py-1.5">
              Дараах →
            </Link>
          ) : (
            <span className="px-3 py-1.5 text-stone-400">Дараах →</span>
          )}
        </nav>
      )}
    </main>
  );
}
