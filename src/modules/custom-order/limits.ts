// No imports: client components read these too.

/** A product order: 1–20 of each product, at most 50 different products. */
export const PRODUCT_ORDER_LIMITS = { maxQty: 20, maxLines: 50 } as const;
