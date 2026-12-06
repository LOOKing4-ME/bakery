"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState } from "react";
import { buttonClass, inputClass } from "@/components/ui/styles";
import { formatMnt } from "@/lib/money";
import { type CakeOrderState, createCakeOrderAction } from "@/modules/cake-builder/actions";
import { type ChoiceRow, labelOf, quoteCake } from "@/modules/cake-builder/quote";
import type { Draft } from "@/modules/cake-builder/steps";

export type WhenInfo = { bakery: string; leadDays: number; days: string[]; pickup: boolean; districts: { code: string; label: string }[] };
type Props = { slug: string; rows: ChoiceRow[]; draft: Draft; photos: File[]; info: WhenInfo; signedIn: boolean; backTo: string; onEdit: () => void; onSent: () => void };

const SLOTS = ["10–12", "12–14", "14–16", "16–18"];
const WEEKDAYS = ["Ня", "Да", "Мя", "Лх", "Пү", "Ба", "Бя"];
const chip = "rounded-2xl border-[1.5px] border-line bg-field has-checked:border-ink has-checked:bg-ink has-checked:text-surface has-focus-visible:outline-2 has-focus-visible:outline-brand";

/** «Огноо, хүргэлт» (canvas "4c"): the screen after the steps, not counted as one. Sends the request. */
export function When({ slug, rows, draft, photos, info, signedIn, backTo, onEdit, onSent }: Props) {
  const router = useRouter();
  const [state, action, pending] = useActionState<CakeOrderState, FormData>(createCakeOrderAction, {});
  const [day, setDay] = useState(info.days[0]);
  const [slot, setSlot] = useState(SLOTS[1]);
  const [delivery, setDelivery] = useState(!info.pickup && info.districts.length > 0);
  const sel = draft.sel;
  const quote = quoteCake(rows, sel);

  useEffect(() => {
    if (!state.code) return;
    onSent();
    router.push(`/orders/${state.code}`);
  }, [state.code, onSent, router]);

  const name = (kind: ChoiceRow["kind"], key: string) => {
    const r = rows.find((x) => x.kind === kind && x.key === key);
    return r ? labelOf(r) : key;
  };
  const head = [name("shape", sel.shape), name("size", sel.size), name("tier", sel.tiers)].join(" · ");
  const rest = [
    name("flavor", sel.flavor),
    name("color", sel.color),
    ...sel.decorations.map((k) => name("decoration", k)),
    ...(sel.text?.trim() ? [`«${sel.text.trim()}»`] : []),
    ...(photos.length ? [`${photos.length} зураг`] : []),
  ].join(" · ");
  const dateLabel = (iso: string) => {
    const d = new Date(`${iso}T00:00:00Z`);
    return { wd: WEEKDAYS[d.getUTCDay()], n: d.getUTCDate(), m: `${d.getUTCMonth() + 1}-р сар` };
  };
  const first = dateLabel(info.days[0]);

  return (
    <form
      data-no-nav=""
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        data.set("slug", slug);
        data.set("cake", JSON.stringify({ ...sel, cakeNotes: draft.notes }));
        for (const p of photos) data.append("images", p);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-6 pb-56"
    >
      <div className="flex items-center gap-3.5">
        <button type="button" onClick={() => history.back()} aria-label="Буцах" className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-field">
          <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <span className="text-[13px] font-bold uppercase tracking-wider text-muted">Сүүлийн алхам</span>
      </div>
      <h1 className="-mt-2 text-[26px] font-extrabold leading-tight tracking-tight">Хэзээ, хаанаас авах вэ?</h1>

      <div className="flex items-center gap-3.5 rounded-[22px] bg-surface p-3.5" data-testid="cake-summary">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-extrabold">{head}</span>
          <span className="text-[13px] leading-snug text-muted">{rest}</span>
        </span>
        <button type="button" onClick={onEdit} className="min-h-11 px-1 text-sm font-bold text-brand">
          Засах
        </button>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-2.5">
        <legend className="mb-2.5 text-sm font-bold">Огноо</legend>
        <div className="-mx-6 flex gap-2 overflow-x-auto px-6 [scrollbar-width:none]">
          {info.days.map((iso) => {
            const d = dateLabel(iso);
            return (
              <label key={iso} className={`relative flex h-[72px] w-[58px] shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 ${chip}`}>
                <input type="radio" name="eventDate" value={iso} checked={day === iso} onChange={() => setDay(iso)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={iso} />
                <span className="text-xs font-semibold opacity-80">{d.wd}</span>
                <span className="text-xl font-extrabold">{d.n}</span>
                <span className="text-[11px] font-semibold opacity-80">{d.m}</span>
              </label>
            );
          })}
        </div>
        <p className="text-[13px] text-muted">
          {info.leadDays > 0 ? `Энэ тогооч ${info.leadDays} хоногийн өмнө захиалга авдаг тул хамгийн эрт ${first.m} ${first.n}.` : "Өнөөдрөөс эхлэн сонгож болно."}
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 text-sm font-bold">Цаг</legend>
        <div className="grid grid-cols-4 gap-2">
          {SLOTS.map((s) => (
            <label key={s} className={`relative flex h-12 cursor-pointer items-center justify-center text-sm font-bold ${chip}`}>
              <input type="radio" name="slot" value={s} checked={slot === s} onChange={() => setSlot(s)} className="absolute inset-0 cursor-pointer opacity-0" />
              {s}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 text-sm font-bold">Авах арга</legend>
        <div className="grid grid-cols-2 rounded-[18px] bg-tint p-1">
          {[
            { value: "pickup", label: "Очиж авах", ok: info.pickup },
            { value: "delivery", label: "Хүргүүлэх", ok: info.districts.length > 0 },
          ].map((o) => (
            <label
              key={o.value}
              className="relative flex h-[46px] cursor-pointer items-center justify-center rounded-[14px] text-[15px] font-bold has-checked:bg-surface has-checked:shadow-[0_1px_4px_rgb(0_0_0/0.18)] has-disabled:cursor-not-allowed has-disabled:opacity-40 has-focus-visible:outline-2 has-focus-visible:outline-brand"
            >
              <input
                type="radio"
                name="fulfillment"
                value={o.value}
                disabled={!o.ok}
                checked={(o.value === "delivery") === delivery}
                onChange={() => setDelivery(o.value === "delivery")}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              {o.label}
            </label>
          ))}
        </div>
        {delivery ? (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              Дүүрэг
              <select name="district" required className={inputClass}>
                {info.districts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              Хаяг
              <textarea name="address" required rows={2} maxLength={300} placeholder="Хороо, байр, орц, тоот" className={`${inputClass} py-3`} />
            </label>
            <p className="text-[13px] text-muted">Хүргэлтийн үнийг тогооч үнийн саналдаа нэмж тооцно.</p>
          </div>
        ) : (
          <p className="rounded-[18px] bg-surface px-4 py-3.5 text-[13px] leading-relaxed text-muted">
            <span className="block text-[15px] font-extrabold text-ink">{info.bakery}</span>
            Хаягийг тогооч баталсны дараа харуулна.
          </p>
        )}
      </fieldset>

      <label className="flex flex-col gap-2 text-sm font-bold">
        Тогоочид хэлэх зүйл
        <textarea name="note" rows={2} maxLength={2000} placeholder="Заавал биш" className={`${inputClass} py-3`} />
      </label>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-md flex-col gap-2.5 px-6">
          <p className="flex justify-between gap-3 text-sm text-muted">
            <span>
              {dateLabel(day).m} {dateLabel(day).n} · {slot} · {delivery ? "Хүргэлт" : "Очиж авна"}
            </span>
            <span className="font-bold text-ink">{quote.ok ? `${formatMnt(quote.value.total)} · жишээ` : "—"}</span>
          </p>
          <p role="status" className="text-center text-sm font-bold text-danger empty:hidden" data-testid="form-error">
            {state.error}
          </p>
          {signedIn ? (
            <button type="submit" disabled={pending || !quote.ok} className={buttonClass("primary", "h-[60px] text-base")}>
              {pending ? "Илгээж байна…" : "Хүсэлт илгээх"}
            </button>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(backTo)}`} className={buttonClass("primary", "h-[60px] text-base")}>
              Нэвтэрч илгээх
            </Link>
          )}
          <span className="text-center text-xs text-muted">Тогооч үнийн санал илгээсний дараа урьдчилгаа төлнө.</span>
        </div>
      </div>
    </form>
  );
}
