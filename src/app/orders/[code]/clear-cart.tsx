"use client";

import { useEffect } from "react";
import { readCart, writeCart } from "@/app/b/[slug]/cart";

/** A product order was placed from this bakery's cart: the cart is done with. */
export function ClearCart({ slug }: { slug: string }) {
  useEffect(() => {
    if (readCart()?.slug === slug) writeCart(null);
  }, [slug]);
  return null;
}
