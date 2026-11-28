"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { openBakeryAction, type OpenBakeryState } from "@/modules/identity/actions";
import { suggestSlug } from "@/modules/identity/slug";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";
import { buttonClass, inputClass } from "@/components/ui/styles";

const DELIVERS = [
  { value: "yes", label: "Тийм", hint: "Хүргэж өгнө" },
  { value: "no", label: "Үгүй", hint: "Зөвхөн ирж авна" },
] as const;
const CAKES = [
  { value: "yes", label: "Хийнэ", hint: "Захиалагч өөрийн тортоо бүтээж захиална" },
  { value: "no", label: "Хийхгүй", hint: "Зөвхөн бэлэн бүтээгдэхүүн" },
] as const;

const label = "text-sm font-bold";

/**
 * Opening a bakery in two steps, as on the canvas ("13 · Бэйкери нээх"): name, address and phone, then what it does.
 * One form and one submit; before the script runs both steps simply show one under the other.
 */
export function OpenBakeryForm({ defaultPhone, back }: { defaultPhone: string; back: React.ReactNode }) {
  const [state, action, pending] = useActionState<OpenBakeryState, FormData>(openBakeryAction, {});
  const [name, setName] = useState(state.values?.name ?? "");
  const [slug, setSlug] = useState(state.values?.slug ?? "");
  const [delivers, setDelivers] = useState(state.values?.delivers ?? "");
  const [cakes, setCakes] = useState(state.values?.customCakes ?? "");
  // Keep suggesting an address from the name until the owner types one themselves.
  const [slugEdited, setSlugEdited] = useState(Boolean(state.values?.slug));
  const [wizard, setWizard] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const first = useRef<HTMLDivElement>(null);

  useEffect(() => setWizard(true), []);
  // A refused name or address: back to the first step, where it is.
  useEffect(() => {
    if (state.error) setStep(1);
  }, [state]);

  const next = () => {
    const fields = [...(first.current?.querySelectorAll("input") ?? [])];
    if (fields.every((f) => f.reportValidity())) setStep(2);
  };
  const shows = (s: 1 | 2) => !wizard || step === s;

  return (
    <form
      action={action}
      onSubmit={(e) => {
        // Sent inside a transition: a refused submit keeps what was typed and chosen (React resets <form action>).
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-7"
    >
      <div className="flex items-center gap-4">
        {wizard && step === 2 ? (
          <button type="button" onClick={() => setStep(1)} aria-label="Өмнөх алхам" className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-field">
            <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        ) : (
          back
        )}
        <div aria-hidden className="grid flex-1 grid-cols-2 gap-1.5">
          <span className="h-1 rounded-full bg-brand" />
          <span className={`h-1 rounded-full ${wizard && step === 1 ? "bg-tint" : "bg-brand"}`} />
        </div>
        <span className="text-sm font-semibold text-muted">{wizard ? `${step} / 2` : "1–2"}</span>
      </div>

      <div ref={first} hidden={!shows(1)} className="flex flex-col gap-7">
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-bold uppercase tracking-wider text-muted">Бэйкери нээх</p>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Бэйкерийнхээ тухай</h1>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="bakery-name" className={label}>
            Нэр
          </label>
          <input
            id="bakery-name"
            name="name"
            required
            maxLength={80}
            value={name}
            placeholder="Жишээ нь: Демо Торт"
            onChange={(e) => {
              setName(e.target.value);
              if (!slugEdited) setSlug(suggestSlug(e.target.value));
            }}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="bakery-slug" className={label}>
            Хаяг
          </label>
          <span className="flex min-h-12 items-stretch overflow-hidden rounded-2xl border-[1.5px] border-line bg-field focus-within:border-brand">
            <span aria-hidden className="flex items-center pl-4 text-muted">
              /b/
            </span>
            <input
              id="bakery-slug"
              aria-describedby="bakery-slug-hint"
              name="slug"
              required
              minLength={3}
              maxLength={40}
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                setSlugEdited(true);
              }}
              className="min-w-0 flex-1 bg-transparent px-1 py-3 text-base outline-none"
            />
          </span>
          <span id="bakery-slug-hint" className="text-sm text-muted">
            Латин жижиг үсэг, тоо, зураас. Үйлчлүүлэгчид энэ хаягаар орно.
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="bakery-phone" className={label}>
            Утас
          </label>
          <input id="bakery-phone" name="phone" type="tel" inputMode="tel" required placeholder="9911 2233" defaultValue={state.values?.phone ?? defaultPhone} className={inputClass} />
        </div>
        {step === 1 && <FormError message={state.error} />}
        {wizard && (
          <button type="button" onClick={next} className={buttonClass("primary", "h-[60px] w-full text-[17px]")}>
            Үргэлжлүүлэх
          </button>
        )}
      </div>

      <div hidden={!shows(2)} className="flex flex-col gap-7">
        {wizard && (
          <div className="flex flex-col gap-2">
            <p className="text-[13px] font-bold uppercase tracking-wider text-muted">Бэйкери нээх</p>
            <h2 className="text-[28px] font-extrabold leading-tight tracking-tight">Юу хийдэг вэ?</h2>
          </div>
        )}
        <Choice legend="Захиалгат торт хийдэг үү?" name="customCakes" options={CAKES} value={cakes} onChange={setCakes}>
          Хэлбэр, амт, үнээ дараа нь «Торт, сонголт, үнэ»-д тэмдэглэнэ.
        </Choice>
        <Choice legend="Хүргэлттэй юу?" name="delivers" options={DELIVERS} value={delivers} onChange={setDelivers}>
          Хүргэлтийн үнэ, дүүргээ дараа нь тохируулна.
        </Choice>
        {wizard && step === 2 && <FormError message={state.error} />}
        <SubmitButton pending={pending}>{pending ? "Нээж байна…" : "Бэйкери нээх"}</SubmitButton>
      </div>
    </form>
  );
}

type Option = { value: string; label: string; hint: string };

function Choice(props: { legend: string; name: string; options: readonly Option[]; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-[15px] font-bold">{props.legend}</legend>
      {props.options.map((o) => (
        <label
          key={o.value}
          className="relative flex min-h-[72px] cursor-pointer flex-col justify-center gap-0.5 rounded-[1.25rem] border-[1.5px] border-line bg-surface px-[18px] py-3 has-checked:border-2 has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-brand"
        >
          <input
            type="radio"
            name={props.name}
            value={o.value}
            required
            checked={props.value === o.value}
            onChange={() => props.onChange(o.value)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
          <span className="text-base font-bold">{o.label}</span>
          <span className="text-sm text-muted">{o.hint}</span>
        </label>
      ))}
      <p className="text-sm text-muted">{props.children}</p>
    </fieldset>
  );
}
