"use client";

import { startTransition, useActionState, useState } from "react";
import { openBakeryAction, type OpenBakeryState } from "@/modules/identity/actions";
import { suggestSlug } from "@/modules/identity/slug";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";
import { Field } from "@/components/ui/field";
import { inputClass } from "@/components/ui/styles";

const DELIVERS = [
  { value: "yes", label: "Тийм", hint: "Хүргэж өгнө" },
  { value: "no", label: "Үгүй", hint: "Зөвхөн ирж авна" },
] as const;

export function OpenBakeryForm({ defaultPhone }: { defaultPhone: string }) {
  const [state, action, pending] = useActionState<OpenBakeryState, FormData>(openBakeryAction, {});
  const [name, setName] = useState(state.values?.name ?? "");
  const [slug, setSlug] = useState(state.values?.slug ?? "");
  const [delivers, setDelivers] = useState(state.values?.delivers ?? "");
  // Keep suggesting an address from the name until the owner types one themselves.
  const [slugEdited, setSlugEdited] = useState(Boolean(state.values?.slug));

  return (
    <form
      action={action}
      onSubmit={(e) => {
        // Sent inside a transition: a refused submit keeps what was typed and chosen (React resets <form action>).
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-4"
    >
      <Field label="Бэйкерийн нэр">
        <input
          name="name"
          required
          maxLength={80}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugEdited) setSlug(suggestSlug(e.target.value));
          }}
          className={inputClass}
        />
      </Field>

      <Field label="Дэлгүүрийн хаяг" hint="Латин жижиг үсэг, тоо, зураас. Үйлчлүүлэгчид энэ хаягаар таны дэлгүүрт орно.">
        <span className="flex items-stretch overflow-hidden rounded-2xl bg-field has-focus-visible:outline-2 has-focus-visible:outline-brand">
          <span aria-hidden className="flex items-center pl-4 text-muted">
            /b/
          </span>
          <input
            name="slug"
            required
            minLength={3}
            maxLength={40}
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugEdited(true);
            }}
            className="min-h-12 min-w-0 flex-1 bg-transparent px-1 py-3 text-base outline-none"
          />
        </span>
      </Field>

      <Field label="Холбоо барих утас">
        <input name="phone" type="tel" inputMode="tel" required defaultValue={state.values?.phone ?? defaultPhone} className={inputClass} />
      </Field>

      <fieldset>
        <legend className="pb-2.5 text-lg font-extrabold">Хүргэлттэй юу?</legend>
        <div className="grid grid-cols-2 gap-3">
          {DELIVERS.map((o) => (
            <label
              key={o.value}
              className="relative flex min-h-[88px] cursor-pointer flex-col justify-center rounded-3xl border-2 border-line bg-surface px-4 py-3 has-checked:border-brand has-checked:bg-field has-focus-visible:outline-2 has-focus-visible:outline-brand"
            >
              <input type="radio" name="delivers" value={o.value} required checked={delivers === o.value} onChange={() => setDelivers(o.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
              <span className="text-lg font-extrabold">{o.label}</span>
              <span className="text-sm text-muted">{o.hint}</span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted">Хүргэлтийн үнэ, дүүргээ дараа нь тохируулна.</p>
      </fieldset>

      <FormError message={state.error} />
      <SubmitButton pending={pending}>{pending ? "Нээж байна…" : "Бэйкери нээх"}</SubmitButton>
    </form>
  );
}
