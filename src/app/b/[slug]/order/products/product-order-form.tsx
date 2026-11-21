"use client";

import { startTransition, useActionState, useState } from "react";
import { formatMnt } from "@/lib/money";
import { type ProductOrderFormState, createProductOrderAction } from "@/modules/custom-order/actions";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";
import { PRODUCT_ORDER_LIMITS } from "@/modules/custom-order/limits";
import { type Delivery, EventSection, HandoverSection, type Pickup, input } from "../fields";

type Line = { id: string; name: string; price: number; leadDays: number };

type Props = {
  slug: string;
  products: Line[];
  initial: Record<string, number>;
  /** Today in Ulaanbaatar, "YYYY-MM-DD". */
  today: string;
  latest: string;
  pickup: Pickup;
  delivery: Delivery;
};

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function ProductOrderForm(p: Props) {
  const [state, action, pending] = useActionState<ProductOrderFormState, FormData>(createProductOrderAction, {});
  const [qty, setQty] = useState<Record<string, number>>(p.initial);
  const chosen = p.products.filter((x) => (qty[x.id] ?? 0) > 0);
  const subtotal = chosen.reduce((s, x) => s + x.price * qty[x.id], 0);
  // Shown for guidance only; the server checks the date against the products' own lead days.
  const earliest = addDays(p.today, Math.max(0, ...chosen.map((x) => x.leadDays)));

  return (
    <form
      action={action}
      // See order-form.tsx: submitting in a transition keeps the form from being reset on a refusal.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="mt-4 space-y-5"
      data-testid="product-order-form"
    >
      <input type="hidden" name="slug" value={p.slug} />

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="mb-3 font-semibold">Бүтээгдэхүүн</h2>
        <ul className="space-y-2 text-sm">
          {p.products.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block font-medium">{x.name}</span>
                <span className="text-stone-500">
                  {formatMnt(x.price)}
                  {x.leadDays > 0 && ` · ${x.leadDays} хоногийн өмнө`}
                </span>
              </span>
              <select
                name={`qty.${x.id}`}
                value={qty[x.id] ?? 0}
                onChange={(e) => setQty({ ...qty, [x.id]: Number(e.target.value) })}
                aria-label={`${x.name}: тоо ширхэг`}
                className="w-20 shrink-0 rounded-lg border border-stone-300 bg-white px-2 py-2 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200"
              >
                {Array.from({ length: PRODUCT_ORDER_LIMITS.maxQty + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex justify-between border-t border-stone-200 pt-2 font-semibold">
          <span>Бүтээгдэхүүний дүн</span>
          <span data-testid="products-subtotal">{formatMnt(subtotal)}</span>
        </p>
        {p.delivery && p.delivery.fee > 0 && (
          <p className="mt-1 text-xs text-stone-500">Хүргүүлбэл {formatMnt(p.delivery.fee)} нэмэгдэнэ.</p>
        )}
      </section>

      <EventSection earliest={earliest} latest={p.latest} values={blank(p)} />
      <HandoverSection pickup={p.pickup} delivery={p.delivery} values={blank(p)} />

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Тайлбар (заавал биш)</span>
          <textarea name="note" rows={3} maxLength={2000} placeholder="Савлагаа, бичих үг, харшил гэх мэт" className={input} />
        </label>
      </section>

      <FormError message={state.error} />
      <SubmitButton pending={pending}>{pending ? "Илгээж байна…" : "Захиалга илгээх"}</SubmitButton>
    </form>
  );
}

const blank = (p: Props) => ({ eventDate: "", eventType: "", fulfillment: p.pickup ? "pickup" : "delivery", district: "", address: "" });
