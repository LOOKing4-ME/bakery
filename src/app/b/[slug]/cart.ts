"use client";

import { useEffect, useState } from "react";

// The cart of ready-made products: one bakery at a time, kept on this device (localStorage). Prices are never kept here;
// the checkout page and the server read them from the bakery's products.

export type Cart = { slug: string; items: Record<string, number> };

const KEY = "cart";
const EVENT = "cart-change";

export function readCart(): Cart | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null") as Cart | null;
    return c && typeof c.slug === "string" && c.items && typeof c.items === "object" ? c : null;
  } catch {
    return null;
  }
}

export function writeCart(cart: Cart | null) {
  try {
    if (cart && Object.keys(cart.items).length > 0) localStorage.setItem(KEY, JSON.stringify(cart));
    else localStorage.removeItem(KEY);
  } catch {}
  dispatchEvent(new Event(EVENT));
}

/** Adds to this bakery's cart; a cart from another bakery is replaced only if `replace` says yes. */
export function addToCart(slug: string, productId: string, qty: number, max: number, replace: () => boolean): boolean {
  const cart = readCart();
  if (cart && cart.slug !== slug && Object.keys(cart.items).length > 0 && !replace()) return false;
  const items = cart?.slug === slug ? { ...cart.items } : {};
  items[productId] = Math.min(max, (items[productId] ?? 0) + qty);
  writeCart({ slug, items });
  return true;
}

/** The checkout page for this cart: its quantities travel in the query, as before the cart existed. */
export const checkoutHref = (cart: Cart) =>
  `/b/${cart.slug}/order/products?${new URLSearchParams(Object.entries(cart.items).map(([id, n]) => [`qty.${id}`, String(n)]))}`;

/** This bakery's cart, kept up to date as it changes (here or in another tab). Null before the page has loaded. */
export function useCart(slug: string): Cart | null {
  const [cart, setCart] = useState<Cart | null>(null);
  useEffect(() => {
    const read = () => {
      const c = readCart();
      setCart(c?.slug === slug ? c : { slug, items: {} });
    };
    read();
    addEventListener(EVENT, read);
    addEventListener("storage", read);
    return () => {
      removeEventListener(EVENT, read);
      removeEventListener("storage", read);
    };
  }, [slug]);
  return cart;
}
