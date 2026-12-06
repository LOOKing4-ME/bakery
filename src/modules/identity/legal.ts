export type LegalType = "individual" | "llc";

/**
 * Mongolian register number, normalized, or null.
 * Individuals: 2 Cyrillic letters + 8 digits (e.g. УБ12345678). Companies (ХХК): 7 digits.
 */
export function checkRegisterNo(type: LegalType, input: string): string | null {
  const value = input.trim().toUpperCase();
  const re = type === "individual" ? /^[А-ЯЁӨҮ]{2}\d{8}$/ : /^\d{7}$/;
  return re.test(value) ? value : null;
}

/** ISO 13616 mod-97 check: move the first 4 chars to the end, letters → numbers, remainder must be 1. */
function ibanChecksumOk(iban: string): boolean {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const digits = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  }
  return remainder === 1;
}

/**
 * Payout account: a Mongolian IBAN (MN + 18 digits, valid checksum) or a bank's own 8–16 digit
 * account number. Returns the normalized value and its last four digits, or null.
 */
export function checkAccountNumber(input: string): { value: string; last4: string } | null {
  const value = input.replace(/[\s-]/g, "").toUpperCase();
  const isIban = /^MN\d{18}$/.test(value) && ibanChecksumOk(value);
  const isLocal = /^\d{8,16}$/.test(value);
  if (!isIban && !isLocal) return null;
  return { value, last4: value.slice(-4) };
}

export const BANKS = {
  khan: "Хаан банк",
  golomt: "Голомт банк",
  tdb: "Худалдаа хөгжлийн банк",
  xac: "Хас банк",
  state: "Төрийн банк",
  capitron: "Капитрон банк",
  bogd: "Богд банк",
  mbank: "М банк",
  arig: "Ариг банк",
  transport: "Тээвэр хөгжлийн банк",
  nib: "Үндэсний хөрөнгө оруулалтын банк",
  credit: "Кредит банк",
  chinggis_khaan: "Чингис хаан банк",
} as const;

export type BankCode = keyof typeof BANKS;
