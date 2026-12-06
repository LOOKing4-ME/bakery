"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/ui/styles";
import { formatMnt } from "@/lib/money";
import { addToCart, checkoutHref, useCart } from "../../cart";

type Props = { slug: string; productId: string; name: string; price: number; max: number };

/**
 * How many, then into this bakery's cart; the customer stays here and goes on shopping. «Сагс» opens the checkout.
 * Without JavaScript the form still works: it goes straight to the checkout with this product chosen.
 */
export function AddToOrder({ slug, productId, name, price, max }: Props) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const cart = useCart(slug);
  const count = cart ? Object.values(cart.items).reduce((s, n) => s + n, 0) : 0;
  const set = (n: number) => setQty(Math.max(1, Math.min(max, Number.isFinite(n) ? Math.round(n) : 1)));
  const step = "press flex size-11 items-center justify-center rounded-full text-2xl text-ink disabled:opacity-35";
  return (
    <form
      action={`/b/${slug}/order/products`}
      method="get"
      data-testid="add-to-order"
      onSubmit={(e) => {
        e.preventDefault();
        const ok = addToCart(slug, productId, qty, max, () => confirm("Сагсанд өөр бэйкерийн бүтээгдэхүүн байна. Сагсыг хоослоод энийг нэмэх үү?"));
        if (ok) setAdded(true);
      }}
    >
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
            onChange={(e) => {
              set(Number(e.target.value));
              setAdded(false);
            }}
            aria-label={`${name}: тоо ширхэг`}
            className="w-10 bg-transparent text-center text-[17px] font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button type="button" aria-label="Нэгээр нэмэх" onClick={() => set(qty + 1)} disabled={qty >= max} className={step}>
            +
          </button>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-nav z-30 mb-3">
        <div className="mx-auto flex max-w-md flex-col gap-2 px-6">
          <p role="status" className="text-center text-sm font-bold text-success empty:hidden">
            {added ? `Сагсанд нэмэгдлээ` : ""}
          </p>
          <div className="flex gap-2.5">
            <button type="submit" className={buttonClass(count > 0 ? "soft" : "primary", "h-[60px] flex-1 text-[17px]")}>
              Сагсанд нэмэх · {formatMnt(price * qty)}
            </button>
            {cart && count > 0 && (
              <Link href={checkoutHref(cart)} className={buttonClass("primary", "h-[60px] shrink-0 px-5 text-[17px]")} data-testid="cart-link">
                Сагс · {count}
              </Link>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
