"use client";

import { useActionState } from "react";
import { buttonClass, inputClass } from "@/components/ui/styles";
import { type CakeSetupState, addOwnFlavorAction, setCustomCakesAction, setLeadDaysAction } from "@/modules/cake-builder/actions";
import { FLAVORS } from "@/modules/cake-builder/catalog";

function Feedback({ state }: { state: CakeSetupState }) {
  return (
    <p role="status" className={`min-h-5 text-sm font-bold ${state.error ? "text-danger" : "text-success"}`}>
      {state.error ?? (state.saved ? "Хадгалагдлаа." : "")}
    </p>
  );
}

/** "＋ Өөр амт": a flavour the catalog lacks, with its sponge colour (shapes and decorations cannot be added: they need 3D). */
export function OwnFlavorForm() {
  const [state, action, pending] = useActionState<CakeSetupState, FormData>(addOwnFlavorAction, {});
  return (
    <details className="rounded-2xl bg-surface p-4">
      <summary className="min-h-11 cursor-pointer list-none text-[15px] font-bold text-brand">＋ Өөр амт нэмэх</summary>
      <form action={action} className="mt-3 flex flex-col gap-3" aria-label="Өөр амт нэмэх">
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Нэр
          <input name="name" required maxLength={40} className={inputClass} />
        </label>
        <div className="flex gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            Бялууны өнгө
            <input name="hex" type="color" defaultValue={FLAVORS.vanilla.inner} className="h-12 w-20 cursor-pointer rounded-xl border-[1.5px] border-line bg-field p-1" />
          </label>
          <label className="flex flex-1 flex-col gap-1.5 text-sm font-bold">
            Нэмэлт үнэ ₮
            <input name="price" inputMode="numeric" placeholder="0" className={inputClass} />
          </label>
        </div>
        <Feedback state={state} />
        <button type="submit" disabled={pending} className={buttonClass("soft")}>
          Нэмэх
        </button>
      </form>
    </details>
  );
}

/** "Захиалгат торт хийдэг үү?" asked when the bakery opened, changeable here. */
export function CustomCakesForm({ on }: { on: boolean }) {
  const [state, action, pending] = useActionState<CakeSetupState, FormData>(setCustomCakesAction, {});
  return (
    <form action={action} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface p-4" aria-label="Захиалгат торт">
      <input type="hidden" name="on" value={on ? "no" : "yes"} />
      <div>
        <p className="text-[15px] font-bold">Захиалгат торт {on ? "хийнэ" : "хийхгүй"}</p>
        <Feedback state={state} />
      </div>
      <button type="submit" disabled={pending} className={buttonClass("soft", "min-h-11")}>
        {on ? "Түр зогсоох" : "Нээх"}
      </button>
    </form>
  );
}

export function LeadDaysForm({ days }: { days: number }) {
  const [state, action, pending] = useActionState<CakeSetupState, FormData>(setLeadDaysAction, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2" aria-label="Захиалгын хугацаа">
      <label htmlFor="lead-days" className="text-sm text-muted">
        Хамгийн багадаа
      </label>
      <input id="lead-days" name="days" type="number" min={0} max={60} defaultValue={days} className={`${inputClass.replace("w-full", "")} w-20`} />
      <span className="text-sm text-muted">хоногийн өмнө захиална</span>
      <button type="submit" disabled={pending} className={buttonClass("soft", "min-h-11")}>
        Хадгалах
      </button>
      <Feedback state={state} />
    </form>
  );
}
