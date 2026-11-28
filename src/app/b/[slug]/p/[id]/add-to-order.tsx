"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/styles";
import { formatMnt } from "@/lib/money";

type Props = { slug: string; productId: string; name: string; price: number; max: number };

/**
 * How many, and on to the order form with that product chosen. A plain GET form, so it works without JavaScript
 * (the number can be typed) and survives the login redirect. Other products can be added on the order form.
 */
export function AddToOrder({ slug, productId, name, price, max }: Props) {
  const [qty, setQty] = useState(1);
  const set = (n: number) => setQty(Math.max(1, Math.min(max, Number.isFinite(n) ? Math.round(n) : 1)));
  const step = "press flex size-11 items-center justify-center rounded-full text-2xl text-ink disabled:opacity-35";
  return (
    <form action={`/b/${slug}/order/products`} method="get" data-testid="add-to-order">
      <div className="mt-7 flex items-center justify-between">
        <label htmlFor="qty" className="text-base font-semibold">
          Тоо ширхэг
        </label>
        <div className="flex items-center gap-1 rounded-full border border-line p-1">
          <button type="button" aria-label="Нэгээр хасах" onClick={() => set(qty - 1)} disabled={qty <= 1} className={step}>
            −
          </button>
          <input
            id="qty"
            name={`qty.${productId}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={max}
            value={qty}
            onChange={(e) => set(Number(e.target.value))}
            aria-label={`${name}: тоо ширхэг`}
            className="w-10 bg-transparent text-center text-[17px] font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button type="button" aria-label="Нэгээр нэмэх" onClick={() => set(qty + 1)} disabled={qty >= max} className={step}>
            +
          </button>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-nav z-30 mb-3">
        <div className="mx-auto max-w-md px-4">
          <button type="submit" className={buttonClass("primary", "h-[60px] w-full text-[17px]")}>
            Сагсанд нэмэх · {formatMnt(price * qty)}
          </button>
        </div>
      </div>
    </form>
  );
}
