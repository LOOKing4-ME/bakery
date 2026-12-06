"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { buttonClass, inputClass } from "@/components/ui/styles";
import { formatMnt } from "@/lib/money";
import { COLORS, type Kind, LIMITS, SIZES } from "@/modules/cake-builder/catalog";
import { type CakeSelection, type ChoiceRow, gramsOf, innerOf, labelOf, quoteCake } from "@/modules/cake-builder/quote";
import { type Draft, type NoteStep, type StepId, defaultDraft, icingOf, optionsOf, restoreDraft, tierFits, visibleSteps, withSize, withTier } from "@/modules/cake-builder/steps";
import { CakeView } from "./cake-view";
import { When, type WhenInfo } from "./when";

type Props = { slug: string; rows: ChoiceRow[]; signedIn: boolean; when: WhenInfo };

const quote0 = (rows: ChoiceRow[], sel: CakeSelection) => quoteCake(rows, sel).ok;
const plus = (n: number) => (n > 0 ? `+${formatMnt(n)}` : "");

/**
 * «Өөрийн торт бүтээх» (canvas "4 · Өөрийн торт"): up to seven steps over one live cake and price. The draft stays in this
 * tab (sessionStorage) so signing in, reloading or coming back keeps it; photos are never kept. Browser back = previous step.
 */
export function Builder({ slug, rows, signedIn, when }: Props) {
  const steps = visibleSteps(rows);
  const storeKey = `cake:${slug}`;
  const [draft, setDraft] = useState<Draft>(() => defaultDraft(rows));
  const [at, setAt] = useState(0);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const sel = draft.sel;

  // Read the tab's draft and the step from the URL once, after the first paint (the server has neither).
  useEffect(() => {
    try {
      setDraft(restoreDraft(rows, JSON.parse(sessionStorage.getItem(storeKey) ?? "null")));
    } catch {}
    const fromUrl = () => {
      const n = Number(new URLSearchParams(location.search).get("step"));
      setAt(Number.isInteger(n) && n >= 1 && n <= steps.length + 1 ? n - 1 : 0);
    };
    fromUrl();
    addEventListener("popstate", fromUrl);
    return () => removeEventListener("popstate", fromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(storeKey, JSON.stringify(draft));
    } catch {}
  }, [draft, storeKey]);

  // Sent: the next cake starts afresh.
  const forget = useCallback(() => {
    try {
      sessionStorage.removeItem(storeKey);
    } catch {}
  }, [storeKey]);
  const go = (i: number) => {
    history.pushState(null, "", `?step=${i + 1}`);
    setAt(i);
    scrollTo({ top: 0 });
  };
  const set = (patch: Partial<CakeSelection>) => setDraft((d) => ({ ...d, sel: { ...d.sel, ...patch } }));
  const step = steps[at] ?? steps[0];
  if (at === steps.length && quote0(rows, sel))
    return (
      <When
        slug={slug}
        rows={rows}
        draft={draft}
        photos={photos.map((p) => p.file)}
        info={when}
        signedIn={signedIn}
        backTo={`/b/${slug}/cake?step=${steps.length + 1}`}
        onEdit={() => go(0)}
        onSent={forget}
      />
    );
  const quote = quoteCake(rows, sel);
  const flavor = rows.find((r) => r.kind === "flavor" && r.key === sel.flavor);
  const isLast = at === steps.length - 1;

  const radios = (kind: Kind, label: string, cols: string) => (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-2.5 text-sm font-bold">{label}</legend>
      <div className={`grid gap-2.5 ${cols}`}>
        {optionsOf(rows, kind).map((o) => {
          const value = kind === "tier" ? sel.tiers : (sel[kind as "shape" | "size" | "flavor" | "color"] as string);
          // A tier too big for the size moves the cake up to a size that fits (withTier); off only when none does.
          const moved = kind === "tier" && !tierFits(o, sel.size) ? withTier(rows, sel, o.key) : undefined;
          const fits = moved !== null;
          const sub =
            kind === "size" ? formatMnt(o.price) : moved ? `${labelOf({ kind: "size", key: moved.size, name: null })} болно · ${plus(o.price)}` : plus(o.price);
          return (
            <label
              key={o.key}
              className={`relative flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-[1.5px] border-line bg-field px-2 py-2.5 text-center has-checked:border-2 has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-brand has-disabled:cursor-not-allowed has-disabled:opacity-50`}
            >
              <input
                type="radio"
                name={kind}
                value={o.key}
                checked={value === o.key}
                disabled={!fits}
                onChange={() =>
                  kind === "size"
                    ? setDraft((d) => ({ ...d, sel: withSize(rows, d.sel, o.key) }))
                    : kind === "tier"
                      ? setDraft((d) => ({ ...d, sel: withTier(rows, d.sel, o.key) ?? d.sel }))
                      : set({ [kind]: o.key })
                }
                className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              />
              <span className="text-[15px] font-bold">{labelOf(o)}</span>
              {sub && <span className="text-xs text-muted">{sub}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );

  // A short note under the step's choices, kept with the draft and sent under the step's name.
  const note = (step: NoteStep, label: string, placeholder: string) => (
    <label className="flex flex-col gap-2 text-sm font-bold">
      {label}
      <textarea
        rows={2}
        value={draft.notes[step] ?? ""}
        maxLength={LIMITS.note}
        onChange={(e) => setDraft((d) => ({ ...d, notes: { ...d.notes, [step]: e.target.value } }))}
        placeholder={placeholder}
        className={`${inputClass} py-3`}
      />
    </label>
  );

  const body: Record<StepId, React.ReactNode> = {
    shape: (
      <div className="flex flex-col gap-5">
        {optionsOf(rows, "shape").length > 1 && radios("shape", "Хэлбэр", "grid-cols-3")}
        {optionsOf(rows, "size").length > 1 && radios("size", "Хэмжээ", "grid-cols-3")}
        <p className="text-sm text-muted">{SIZES[sel.size as keyof typeof SIZES]?.serves} хүний торт</p>
      </div>
    ),
    tier: radios("tier", "Давхар", "grid-cols-3"),
    flavor: (
      <div className="flex flex-col gap-4">
        {radios("flavor", "Амт", "grid-cols-2")}
        {note("flavor", "Амтны тайлбар", "Заавал биш: бага чихэртэй, самаргүй гэх мэт")}
      </div>
    ),
    color: (
      <div className="flex flex-col gap-4">
        {radios("color", "Өнгө", "grid-cols-3")}
        {sel.color === "custom" && (
          <label className="flex items-center gap-3 text-sm font-bold">
            Дурын өнгө
            <input type="color" value={icingOf(sel)} onChange={(e) => set({ customColor: e.target.value })} className="h-12 w-20 cursor-pointer rounded-xl border-[1.5px] border-line bg-field p-1" />
            <span className="font-normal text-muted">Тогооч баталгаажуулна</span>
          </label>
        )}
        {note("color", "Өнгөний тайлбар", "Заавал биш: цайвар, хоёр өнгө холих гэх мэт")}
      </div>
    ),
    decoration: (
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 text-sm font-bold">Чимэглэл · олныг сонгож болно</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {optionsOf(rows, "decoration").map((o) => (
            <label
              key={o.key}
              className="relative flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-[1.5px] border-line bg-field px-2 py-2.5 has-checked:border-2 has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-brand"
            >
              <input
                type="checkbox"
                checked={sel.decorations.includes(o.key)}
                onChange={(e) => set({ decorations: e.target.checked ? [...sel.decorations, o.key] : sel.decorations.filter((k) => k !== o.key) })}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
              <span className="text-[15px] font-bold">{labelOf(o)}</span>
              {o.price > 0 && <span className="text-xs text-muted">{plus(o.price)}</span>}
            </label>
          ))}
        </div>
        <div className="mt-2">{note("decoration", "Чимэглэлийн тайлбар", "Заавал биш: хаана, ямар өнгөөр гэх мэт")}</div>
      </fieldset>
    ),
    writing: (
      <div className="flex flex-col gap-4">
        {optionsOf(rows, "writing").length > 0 && (
          <label className="flex flex-col gap-2 text-sm font-bold">
            Тортон дээрх бичиг {plus(optionsOf(rows, "writing")[0].price)}
            <input value={sel.text ?? ""} maxLength={LIMITS.writing} onChange={(e) => set({ text: e.target.value })} placeholder="Жишээ нь: Төрсөн өдрийн мэнд!" className={inputClass} />
          </label>
        )}
        {note("writing", "Нэмэлт тайлбар", "Тортны талаар хэлэх бусад зүйл")}
      </div>
    ),
    photos: signedIn ? (
      <div className="flex flex-col gap-4">
        <label className="relative flex h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-[28px] border-2 border-dashed border-line bg-surface text-center has-focus-visible:outline-2 has-focus-visible:outline-brand">
          <span className="text-base font-extrabold">Зураг сонгох</span>
          <span className="text-[13px] text-muted">3 хүртэл</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={photos.length >= 3}
            onChange={(e) => {
              const add = [...(e.target.files ?? [])].map((file) => ({ file, url: URL.createObjectURL(file) }));
              setPhotos((p) => [...p, ...add].slice(0, 3));
              e.target.value = "";
            }}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        {photos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2.5">
            {photos.map((p, i) => (
              <li key={p.url} className="relative h-26 overflow-hidden rounded-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local blob preview */}
                <img src={p.url} alt={`Жишээ зураг ${i + 1}`} className="size-full object-cover" />
                <button
                  type="button"
                  aria-label={`Зураг ${i + 1}-ийг хасах`}
                  onClick={() => setPhotos((list) => list.filter((x) => x !== p))}
                  className="absolute right-1 top-1 flex size-11 items-center justify-center rounded-full bg-ink/70 text-surface"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-[13px] text-muted">Заавал биш. Тогооч зургийг харж үнийн санал гаргана.</p>
      </div>
    ) : (
      <div className="flex flex-col gap-3 rounded-3xl bg-surface p-5">
        <p className="text-[15px]">Зураг нэмэхийн тулд нэвтэрнэ үү. Таны сонголт хадгалагдсан.</p>
        <Link href={`/login?next=${encodeURIComponent(`/b/${slug}/cake?step=${at + 1}`)}`} className={buttonClass("soft")}>
          Нэвтрэх
        </Link>
        <p className="text-[13px] text-muted">Заавал биш: зураггүйгээр үргэлжлүүлж болно.</p>
      </div>
    ),
  };

  return (
    <div data-no-nav="" className="flex flex-col gap-5 pb-48">
      <div className="flex items-center gap-4">
        <Link href={`/b/${slug}`} aria-label="Гарах" className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-field">
          <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
        <div className="grid flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-hidden>
          {steps.map((s, i) => (
            <div key={s.id} className={`h-1 rounded-full ${i <= at ? "bg-brand" : "bg-line"}`} />
          ))}
        </div>
        <span className="text-sm font-semibold text-muted" data-testid="step-count">
          {at + 1} / {steps.length}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-[13px] font-bold uppercase tracking-wider text-muted">
          Алхам {at + 1} · {step.name}
        </p>
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">{step.title}</h1>
      </div>

      {step.id !== "photos" && (
        <CakeView
          look={{
            shape: sel.shape,
            grams: gramsOf(sel.size),
            tiers: Number(sel.tiers) || 1,
            inner: flavor ? innerOf(flavor) : COLORS.sand.hex,
            icing: icingOf(sel),
            decorations: sel.decorations,
            text: sel.text ?? "",
            cut: step.id === "flavor",
          }}
          hint={step.id === "flavor" ? "Зүсэж дотрыг нь харуулав · Жишээ дүрслэл" : "Хуруугаараа эргүүлнэ · Жишээ дүрслэл"}
        />
      )}

      {body[step.id]}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-md flex-col gap-3 px-6">
          <p className="flex justify-between text-sm text-muted">
            <span>Одоогийн үнэ · жишээ</span>
            <span className="font-bold text-ink" data-testid="cake-price">
              {quote.ok ? formatMnt(quote.value.total) : "—"}
            </span>
          </p>
          <div className="flex gap-2.5">
            {at > 0 && (
              <button type="button" onClick={() => go(at - 1)} className={buttonClass("soft", "h-[60px] w-26 shrink-0 text-base")}>
                Буцах
              </button>
            )}
            {isLast ? (
              <button type="button" disabled={!quote.ok} onClick={() => go(steps.length)} className={buttonClass("primary", "h-[60px] flex-1 text-base disabled:opacity-50")}>
                Дараах: Огноо, хүргэлт
              </button>
            ) : (
              <button type="button" onClick={() => go(at + 1)} className={buttonClass("primary", "h-[60px] flex-1 text-base")}>
                Дараах: {steps[at + 1].name}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
