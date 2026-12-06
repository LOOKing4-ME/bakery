/**
 * Formats whole tugrik as "100,000₮". Amounts are always integers (spec: no fractions);
 * anything else is a bug upstream, so it throws instead of rounding silently.
 */
export function formatMnt(amount: number, opts: { sign?: boolean } = {}): string {
  if (!Number.isInteger(amount)) throw new Error(`Not a whole tugrik amount: ${amount}`);
  const digits = Math.abs(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sign = amount < 0 ? "-" : opts.sign ? "+" : "";
  return `${sign}${digits}₮`;
}
