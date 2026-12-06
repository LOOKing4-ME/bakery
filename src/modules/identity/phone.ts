/**
 * Normalizes a Mongolian mobile number to E.164 (+976XXXXXXXX), or null if it is not one.
 * Accepts 8 local digits with an optional 976 / +976 prefix; spaces, dashes and brackets are ignored.
 * Mobile numbers start with 5, 6, 8 or 9.
 */
export function normalizePhone(input: string): string | null {
  const compact = input.trim().replace(/[\s\-()]/g, "");
  const match = /^(?:\+?976)?([5689]\d{7})$/.exec(compact);
  return match ? `+976${match[1]}` : null;
}

/** "+97699112233" → "9911 ••••", for showing people their own number without spelling it out on screen. */
export const maskPhone = (e164: string) => `${e164.replace(/^\+976/, "").slice(0, 4)} ••••`;
