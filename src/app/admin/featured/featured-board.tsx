"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { buttonClass, cardClass, inputClass } from "@/components/ui/styles";
import { type AdminState, featuredAction } from "@/modules/bakery-admin/actions";

export type BoardRow = { id: string; name: string; place: string; image: string | null; gap: string | null };

type Props = { picked: BoardRow[]; found: BoardRow[]; q: string; max: number };

const round = "press flex size-10 shrink-0 items-center justify-center rounded-full bg-tint text-lg font-bold text-ink disabled:opacity-35";

/**
 * The admin's "Санал болгож буй": a preview in home-page order, the picked list (move, remove) and a search to add.
 * Every press is saved at once; there is no save button. On a phone the search opens in a sheet.
 */
export function FeaturedBoard({ picked, found, q, max }: Props) {
  const [state, action, pending] = useActionState<AdminState, FormData>(featuredAction, {});
  const [adding, setAdding] = useState(Boolean(q));
  const full = picked.length >= max;

  const search = (
    <AddList found={found} q={q} full={full} action={action} pending={pending} />
  );

  return (
    <main className="space-y-8 text-ink" data-testid="featured-admin">
      <header className="space-y-2">
        <Link href="/admin" className="text-sm font-bold text-brand">
          ← Админ
        </Link>
        <h1 className="text-[32px] font-extrabold tracking-tight">Санал болгож буй</h1>
        <p className="text-[15px] text-muted">
          Нүүрний дээд карусельд энэ дарааллаар гарна. Дээд тал нь {max}, зөвхөн нээлттэй, зурагтай бэйкери.
        </p>
        <p role="status" aria-live="polite" className={`min-h-5 text-sm font-bold ${state.error ? "text-danger" : "text-success"}`}>
          {state.error ?? state.notice ?? ""}
        </p>
      </header>

      <section aria-labelledby="preview-title" className="space-y-3">
        <h2 id="preview-title" className="text-sm font-bold">
          Нүүрэнд ингэж харагдана
        </h2>
        <div className="-mx-4 flex gap-3.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {picked.length === 0 ? (
            <p className="flex h-[190px] flex-1 items-center justify-center rounded-3xl border-[1.5px] border-dashed border-line px-5 text-center text-sm text-muted">
              Сонгоогүй үед нүүрэнд энэ хэсэг харагдахгүй.
            </p>
          ) : (
            picked.map((r, i) => (
              <div key={r.id} className={`relative h-[190px] w-[150px] shrink-0 overflow-hidden rounded-3xl bg-tint shadow-card ${r.gap ? "opacity-40" : ""}`}>
                {r.image && (
                  // eslint-disable-next-line @next/next/no-img-element -- a public product photo, already sized
                  <img src={r.image} alt="" className="size-full object-cover" />
                )}
                <span className="absolute left-2.5 top-2.5 flex size-[26px] items-center justify-center rounded-full bg-surface text-[13px] font-extrabold">{i + 1}</span>
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-3 pt-7 text-sm font-extrabold text-white">{r.name}</span>
              </div>
            ))
          )}
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="picked-title" className={`min-w-0 space-y-2.5 p-5 ${cardClass}`}>
          <h2 id="picked-title" className="flex justify-between text-base font-extrabold">
            <span>Сонгосон</span>
            <span className="text-muted" data-testid="featured-count">
              {picked.length} / {max}
            </span>
          </h2>
          {picked.length === 0 && <p className="py-4 text-center text-sm text-muted">Доорх хайлтаас нэмнэ үү.</p>}
          <ol className="space-y-2" data-testid="featured-list">
            {picked.map((r, i) => (
              <li key={r.id} data-testid="featured-row" className="flex items-center gap-2.5 rounded-2xl bg-page/60 p-2.5">
                <span className="w-4 shrink-0 text-center text-sm font-extrabold text-muted">{i + 1}</span>
                <Thumb image={r.image} />
                <span className="min-w-0 flex-1">
                  <span className="block font-extrabold leading-tight [overflow-wrap:anywhere]">{r.name}</span>
                  <span className={`block text-xs ${r.gap ? "font-bold text-danger" : "text-muted"}`}>{r.gap ?? r.place}</span>
                </span>
                <form action={action} className="flex gap-1.5">
                  <input type="hidden" name="bakeryId" value={r.id} />
                  <button name="op" value="up" aria-label={`${r.name}: дээш`} disabled={pending || i === 0} className={round}>
                    ↑
                  </button>
                  <button name="op" value="down" aria-label={`${r.name}: доош`} disabled={pending || i === picked.length - 1} className={round}>
                    ↓
                  </button>
                  <button name="op" value="remove" aria-label={`${r.name}: хасах`} disabled={pending} className={round}>
                    ×
                  </button>
                </form>
              </li>
            ))}
          </ol>
          <p className="pt-1 text-xs text-muted">Хадгалах товч байхгүй: өөрчлөлт шууд хадгалагдаж, бүртгэлд бичигдэнэ.</p>
          <button type="button" onClick={() => setAdding(true)} disabled={full} className={buttonClass("primary", "w-full lg:hidden")}>
            {full ? `Дүүрсэн (${max} / ${max})` : "+ Бэйкери нэмэх"}
          </button>
        </section>

        <section aria-labelledby="add-title" className={`hidden min-w-0 space-y-3 p-5 lg:block ${cardClass}`}>
          <h2 id="add-title" className="text-base font-extrabold">
            Бэйкери нэмэх
          </h2>
          {search}
        </section>
      </div>

      <div className="lg:hidden">
        <Sheet open={adding} onClose={() => setAdding(false)} label="Бэйкери нэмэх">
          <h2 className="mb-3 text-xl font-extrabold">Бэйкери нэмэх</h2>
          {search}
        </Sheet>
      </div>
    </main>
  );
}

function Thumb({ image }: { image: string | null }) {
  return (
    <span className="size-10 shrink-0 overflow-hidden rounded-xl bg-tint">
      {/* eslint-disable-next-line @next/next/no-img-element -- a public product photo */}
      {image && <img src={image} alt="" className="size-full object-cover" />}
    </span>
  );
}

function AddList({ found, q, full, action, pending }: { found: BoardRow[]; q: string; full: boolean; action: (f: FormData) => void; pending: boolean }) {
  return (
    <div className="space-y-3">
      <form method="get" role="search">
        <input type="search" name="q" defaultValue={q} maxLength={80} aria-label="Бэйкери хайх" placeholder="Нэр, дүүргээр хайх" className={inputClass} />
      </form>
      {found.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">Олдсонгүй.</p>
      ) : (
        <ul className="space-y-2" data-testid="featurable-list">
          {found.map((r) => {
            const off = full || Boolean(r.gap);
            return (
              <li key={r.id} data-testid="featurable-row" className="flex items-center gap-3 rounded-2xl bg-page/60 p-2.5">
                <Thumb image={r.image} />
                <span className="min-w-0 flex-1">
                  <span className="block font-extrabold leading-tight [overflow-wrap:anywhere]">{r.name}</span>
                  <span className="block text-xs text-muted">{r.gap ? "Зураггүй тул нэмэх боломжгүй" : r.place}</span>
                </span>
                <form action={action}>
                  <input type="hidden" name="bakeryId" value={r.id} />
                  <button name="op" value="add" disabled={pending || off} aria-label={`${r.name}: нэмэх`} className={buttonClass("primary", "min-h-10 px-4 text-sm")}>
                    {full && !r.gap ? "Дүүрсэн" : "Нэмэх"}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
