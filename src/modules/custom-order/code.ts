import { randomInt } from "node:crypto";

// Order codes are what people read out on the phone and see in URLs (instead of database ids).
// No 0/O, 1/I/L: they are easy to confuse. 31^8 ≈ 8.5e11 codes, drawn with a CSPRNG, so they
// cannot be guessed or enumerated; access is still checked on every request.
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{4}-[${CODE_ALPHABET}]{4}$`);

/** A fresh random code like `K7Q2-M9XD`. Uniqueness is enforced by the database. */
export function newOrderCode(): string {
  const chars = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

export const isOrderCode = (value: string) => CODE_RE.test(value);

/** Turns what someone typed (`k7q2m9xd`, ` K7Q2-M9XD `) into a code, or null. */
export function normalizeOrderCode(input: string): string | null {
  const compact = input.trim().toUpperCase().replace(/-/g, "");
  if (compact.length !== 8) return null;
  const code = `${compact.slice(0, 4)}-${compact.slice(4)}`;
  return isOrderCode(code) ? code : null;
}
