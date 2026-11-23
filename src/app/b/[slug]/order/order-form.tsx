"use client";

import { startTransition, useActionState } from "react";
import { type OrderFormState, type OrderFormValues, createCustomOrderAction } from "@/modules/custom-order/actions";
import type { PricingConfig } from "@/modules/storefront/quote";
import { inputClass } from "@/components/ui/styles";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";
import { Calculator } from "../calculator";
import { type Delivery, EventSection, HandoverSection, type Pickup } from "./fields";

type Props = {
  slug: string;
  pricing: PricingConfig;
  initial: { sizeId?: string; optionIds: string[] };
  earliest: string;
  latest: string;
  pickup: Pickup;
  delivery: Delivery;
};

export function OrderForm(props: Props) {
  const [state, action, pending] = useActionState<OrderFormState, FormData>(createCustomOrderAction, {});
  // Submitted from onSubmit inside a transition, not through <form action>: React resets a form after
  // its action, which put the controlled <select>s back to "Сонгоогүй" in the DOM while the calculator
  // still showed the old choice, so the server priced a different cake. Without the reset, what was
  // typed and the chosen files survive a refusal. `action` stays as the no-JavaScript fallback.
  const values: OrderFormValues = {
    sizeId: props.initial.sizeId ?? "",
    optionIds: props.initial.optionIds,
    eventDate: "",
    eventType: "",
    fulfillment: props.pickup ? "pickup" : "delivery",
    district: "",
    address: "",
    note: "",
  };

  return (
    <form
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="mt-4 space-y-5"
      data-testid="order-form"
    >
      <input type="hidden" name="slug" value={props.slug} />
      <Fields {...props} values={values} />
      <FormError message={state.error} />
      <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : "Хүсэлт илгээх"}</SubmitButton>
    </form>
  );
}

function Fields({ values, ...p }: Props & { values: OrderFormValues }) {
  return (
    <>
      <Calculator config={p.pricing} slug={p.slug} initial={values} inForm />

      <EventSection earliest={p.earliest} latest={p.latest} values={values} />
      <HandoverSection pickup={p.pickup} delivery={p.delivery} values={values} />

      <section className="space-y-3 rounded-3xl bg-surface shadow-card p-4">
        <h2 className="text-lg font-extrabold">Загвар</h2>
        <label className="block text-[15px]">
          <span className="mb-1.5 block font-extrabold">Загварын зураг (5 хүртэл, заавал биш)</span>
          <input
            name="images"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="max-w-full text-sm file:mr-2 file:rounded-full file:border-0 file:bg-tint file:min-h-11 file:px-4 file:py-2 file:font-bold file:text-brand"
          />
          <span className="mt-1 block text-sm text-muted">Зөвхөн та болон тогооч харна. Зураг бүр 5 MB хүртэл.</span>
        </label>
        <label className="block text-[15px]">
          <span className="mb-1.5 block font-extrabold">Тайлбар</span>
          <textarea
            name="note"
            rows={4}
            maxLength={2000}
            defaultValue={values.note}
            placeholder="Өнгө, бичих үг, харшил гэх мэт"
            className={inputClass}
          />
        </label>
      </section>
    </>
  );
}
