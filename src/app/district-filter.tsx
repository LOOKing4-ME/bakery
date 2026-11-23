"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { buttonClass, chipClass } from "@/components/ui/styles";

type Props = {
  options: { code: string; label: string }[];
  selected: string[];
  /** The rest of the current filter, kept when the districts change. */
  keep: [name: string, value: string][];
};

export function DistrictFilter({ options, selected, keep }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={chipClass(selected.length > 0)}>
        Дүүрэг{selected.length > 0 && ` · ${selected.length}`}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Дүүрэг сонгох">
        <form method="get" action="/" aria-label="Дүүргийн шүүлтүүр">
          {keep.map(([name, value], i) => (
            <input key={i} type="hidden" name={name} value={value} />
          ))}
          <h2 className="text-xl font-extrabold">Дүүрэг сонгох</h2>
          <p className="mt-1 text-sm text-muted">Тэнд байрладаг эсвэл тийш хүргэдэг бэйкериуд гарна.</p>
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {options.map((o) => (
              <li key={o.code}>
                <label className="flex min-h-12 items-center gap-2.5 rounded-2xl bg-surface px-3 text-[15px] font-bold has-checked:bg-tint">
                  <input type="checkbox" name="district" value={o.code} defaultChecked={selected.includes(o.code)} className="size-5 accent-brand" />
                  {o.label}
                </label>
              </li>
            ))}
          </ul>
          <button type="submit" className={buttonClass("primary", "mt-5 w-full")}>
            Шүүх
          </button>
        </form>
      </Sheet>
    </>
  );
}
