"use client";

import { type ChoiceRow, labelOf, quoteCake } from "@/modules/cake-builder/quote";
import type { Draft } from "@/modules/cake-builder/steps";
import { formatMnt } from "@/lib/money";

type Props = { slug: string; rows: ChoiceRow[]; draft: Draft; photos: File[]; onEdit: () => void };

/** «Огноо, хүргэлт» (canvas "4c"): the last screen after the steps, not counted as one. */
export function When({ rows, draft, photos, onEdit }: Props) {
  const sel = draft.sel;
  const quote = quoteCake(rows, sel);
  const name = (kind: ChoiceRow["kind"], key: string) => {
    const r = rows.find((x) => x.kind === kind && x.key === key);
    return r ? labelOf(r) : key;
  };
  const summary = [
    name("shape", sel.shape),
    name("size", sel.size),
    name("tier", sel.tiers),
    name("flavor", sel.flavor),
    name("color", sel.color),
    ...sel.decorations.map((k) => name("decoration", k)),
    ...(sel.text?.trim() ? [`«${sel.text.trim()}»`] : []),
    ...(photos.length ? [`${photos.length} зураг`] : []),
  ];
  return (
    <div data-no-nav="" className="flex flex-col gap-5 pb-48">
      <p className="text-[13px] font-bold uppercase tracking-wider text-muted">Сүүлийн алхам</p>
      <h1 className="-mt-3 text-[26px] font-extrabold leading-tight tracking-tight">Хэзээ, хаанаас авах вэ?</h1>
      <div className="flex items-center gap-3.5 rounded-[22px] bg-surface p-3.5" data-testid="cake-summary">
        <p className="min-w-0 flex-1 text-sm leading-relaxed text-muted">{summary.join(" · ")}</p>
        <button type="button" onClick={onEdit} className="min-h-11 px-1 text-sm font-bold text-brand">
          Засах
        </button>
      </div>
      <p className="text-sm">Нийт жишээ үнэ: {quote.ok ? formatMnt(quote.value.total) : "—"}</p>
    </div>
  );
}
