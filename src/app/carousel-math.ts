// The home carousel's geometry (SPEC-design-v2.md). Plain TS so the unit test can load it.

/** Where card i sits when card `at` is in the middle (fractional while dragging), wrapped to the nearest side. */
export function offsetOf(i: number, at: number, n: number): number {
  if (n < 3) return i - at;
  const d = (((i - at) % n) + n) % n;
  return d > n / 2 ? d - n : d;
}
