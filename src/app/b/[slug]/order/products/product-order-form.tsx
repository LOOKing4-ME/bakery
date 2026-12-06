"use client";

import { startTransition, useActionState, useState } from "react";
import { formatMnt } from "@/lib/money";
import { type ProductOrderFormState, createProductOrderAction } from "@/modules/custom-order/actions";
import { inputClass } from "@/components/ui/styles";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";
import { PRODUCT_ORDER_LIMITS } from "@/modules/custom-order/limits";
import { type Delivery, DaySection, HandoverSection, type Pickup } from "../fields";
import { readCart, writeCart } from "../../cart";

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

      <section className="rounded-3xl bg-surface shadow-card p-4">
        <h2 className="mb-3 text-lg font-extrabold">Бүтээгдэхүүн</h2>
        <ul className="space-y-2 text-sm">
          {p.products.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block font-bold">{x.name}</span>
                <span className="text-muted">
                  {formatMnt(x.price)}
                  {x.leadDays > 0 && ` · ${x.leadDays} хоногийн өмнө`}
                </span>
              </span>
              <select
                name={`qty.${x.id}`}
                value={qty[x.id] ?? 0}
                onChange={(e) => {
                  const next = { ...qty, [x.id]: Number(e.target.value) };
                  setQty(next);
                  // The cart follows what is changed here.
                  if (readCart()?.slug === p.slug) writeCart({ slug: p.slug, items: Object.fromEntries(Object.entries(next).filter(([, n]) => n > 0)) });
                }}
                aria-label={`${x.name}: тоо ширхэг`}
                className="min-h-12 w-20 shrink-0 rounded-2xl bg-field px-3 text-base font-bold"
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
        <p className="mt-3 flex justify-between border-t border-line pt-2 font-extrabold">
          <span>Бүтээгдэхүүний дүн</span>
          <span data-testid="products-subtotal">{formatMnt(subtotal)}</span>
        </p>
        {p.delivery && p.delivery.fee > 0 && (
          <p className="mt-1 text-sm text-muted">Хүргүүлбэл {formatMnt(p.delivery.fee)} нэмэгдэнэ.</p>
        )}
      </section>

      <DaySection earliest={earliest} latest={p.latest} values={blank(p)} />
      <HandoverSection pickup={p.pickup} delivery={p.delivery} values={blank(p)} />

      <section className="rounded-3xl bg-surface shadow-card p-4">
        <label className="block text-[15px]">
          <span className="mb-1.5 block font-extrabold">Тайлбар (заавал биш)</span>
          <textarea name="note" rows={3} maxLength={2000} placeholder="Савлагаа, бичих үг, харшил гэх мэт" className={inputClass} />
        </label>
      </section>

      <FormError message={state.error} />
      <SubmitButton pending={pending}>{pending ? "Түр хүлээнэ үү…" : "Төлбөр төлөх"}</SubmitButton>
    </form>
  );
}

const blank = (p: Props) => ({ eventDate: "", fulfillment: p.pickup ? "pickup" : "delivery", district: "", address: "" });
