"use client";

import { startTransition, useActionState, useState } from "react";
import { formatMnt } from "@/lib/money";
import { type OrderFormState, type OrderFormValues, createCustomOrderAction } from "@/modules/custom-order/actions";
import { EVENT_TYPES } from "@/modules/storefront/labels";
import type { PricingConfig } from "@/modules/storefront/quote";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";
import { Calculator } from "../calculator";

type Props = {
  slug: string;
  pricing: PricingConfig;
  initial: { sizeId?: string; optionIds: string[] };
  earliest: string;
  latest: string;
  pickup: { address: string | null } | null;
  delivery: { fee: number; districts: { code: string; label: string }[] } | null;
};

const input =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200";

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
  const [method, setMethod] = useState(values.fulfillment);
  return (
    <>
      <Calculator config={p.pricing} slug={p.slug} initial={values} inForm />

      <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Арга хэмжээ</h2>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Огноо</span>
          <input name="eventDate" type="date" required min={p.earliest} max={p.latest} defaultValue={values.eventDate} className={input} />
          <span className="mt-1 block text-xs text-stone-500">Хамгийн эрт: {p.earliest}</span>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Төрөл (заавал биш)</span>
          <select name="eventType" defaultValue={values.eventType} className={input}>
            <option value="">Сонгоогүй</option>
            {Object.entries(EVENT_TYPES).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Хүлээн авах</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {p.pickup && (
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-stone-300 p-3 text-sm has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50">
              <input
                type="radio"
                name="fulfillment"
                value="pickup"
                checked={method === "pickup"}
                onChange={() => setMethod("pickup")}
                className="mt-0.5 accent-amber-700"
              />
              <span>
                <span className="block font-medium">Очиж авах</span>
                {p.pickup.address && <span className="text-stone-600">{p.pickup.address}</span>}
              </span>
            </label>
          )}
          {p.delivery && (
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-stone-300 p-3 text-sm has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50">
              <input
                type="radio"
                name="fulfillment"
                value="delivery"
                checked={method === "delivery"}
                onChange={() => setMethod("delivery")}
                className="mt-0.5 accent-amber-700"
              />
              <span>
                <span className="block font-medium">Хүргүүлэх</span>
                <span className="text-stone-600">{p.delivery.fee > 0 ? formatMnt(p.delivery.fee) : "Үнэгүй"}</span>
              </span>
            </label>
          )}
        </div>
        {p.delivery && method === "delivery" && (
          <>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Дүүрэг</span>
              <select name="district" required defaultValue={values.district} className={input}>
                <option value="">Сонгоно уу</option>
                {p.delivery.districts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Хаяг</span>
              <input name="address" required maxLength={300} defaultValue={values.address} className={input} />
            </label>
          </>
        )}
      </section>

      <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Загвар</h2>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Загварын зураг (5 хүртэл, заавал биш)</span>
          <input
            name="images"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="max-w-full text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5"
          />
          <span className="mt-1 block text-xs text-stone-500">Зөвхөн та болон тогооч харна. Зураг бүр 5 MB хүртэл.</span>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Тайлбар</span>
          <textarea
            name="note"
            rows={4}
            maxLength={2000}
            defaultValue={values.note}
            placeholder="Өнгө, бичих үг, харшил гэх мэт"
            className={input}
          />
        </label>
      </section>
    </>
  );
}
