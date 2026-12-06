import { memorySms } from "@/lib/sms";

/** The 6-digit code from the newest in-memory SMS. */
export function lastSmsCode(): string {
  const code = memorySms.sent.at(-1)?.text.match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error("no code sent");
  return code;
}

export const wrongCode = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
