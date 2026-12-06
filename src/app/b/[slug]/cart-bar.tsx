"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/styles";
import { checkoutHref, useCart } from "./cart";

/** On the bakery page: once something is in this bakery's cart, a button to the checkout floats above the bottom bar. */
export function CartBar({ slug }: { slug: string }) {
  const cart = useCart(slug);
  const count = cart ? Object.values(cart.items).reduce((s, n) => s + n, 0) : 0;
  if (!cart || count === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-nav z-30 mb-3">
      <div className="mx-auto max-w-md px-6">
        <Link href={checkoutHref(cart)} className={buttonClass("primary", "h-[60px] w-full text-[17px]")} data-testid="cart-link">
          Сагс · {count} бүтээгдэхүүн
        </Link>
      </div>
    </div>
  );
}
