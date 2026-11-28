"use client";

import { useEffect, useState } from "react";
import type { Theme } from "@/app/theme";
import { setThemeAction } from "@/app/theme-action";

/**
 * "Бараан горим" (SPEC-design-v2.md). Without a saved choice the page follows the device; the switch shows what is on
 * screen and saves the opposite. The page changes at once; the cookie keeps it for next time. A plain form without JS.
 */
export function ThemeSwitch({ saved }: { saved: Theme | null }) {
  const [dark, setDark] = useState(saved === "dark");

  useEffect(() => {
    if (saved) return;
    const device = matchMedia("(prefers-color-scheme: dark)");
    setDark(device.matches);
  }, [saved]);

  const next: Theme = dark ? "light" : "dark";
  return (
    <form
      action={setThemeAction}
      onSubmit={() => {
        const root = document.documentElement;
        root.classList.remove("light", "dark");
        root.classList.add(next);
        setDark(!dark);
      }}
    >
      <input type="hidden" name="theme" value={next} />
      <button
        type="submit"
        role="switch"
        aria-checked={dark}
        data-testid="theme-switch"
        className="flex min-h-[60px] w-full items-center justify-between gap-3 whitespace-nowrap text-[17px] font-bold in-[aside]:min-h-11 in-[aside]:text-[15px] in-[aside]:font-semibold"
      >
        Бараан горим
        <span aria-hidden className={`flex h-8 w-[52px] items-center rounded-full p-[3px] transition-colors ${dark ? "justify-end bg-brand" : "justify-start bg-line"}`}>
          <span className={`size-[26px] rounded-full shadow ${dark ? "bg-on-brand" : "bg-surface"}`} />
        </span>
      </button>
    </form>
  );
}
