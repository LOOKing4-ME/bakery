"use server";

import { cookies } from "next/headers";
import { THEME_COOKIE, readTheme } from "./theme";

/** Profile → "Бараан горим": saves the visitor's choice for a year. Anything but light/dark is ignored. */
export async function setThemeAction(form: FormData): Promise<void> {
  const theme = readTheme(String(form.get("theme") ?? ""));
  if (!theme) return;
  (await cookies()).set(THEME_COOKIE, theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: false });
}
