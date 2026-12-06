import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { cookies } from "next/headers";
import { BottomNav } from "./bottom-nav";
import { NavMotion } from "./nav-motion";
import { THEME_COOKIE, readTheme } from "./theme";
import "./globals.css";

// Downloaded at build time and served by us; the visitor's browser never contacts Google. cyrillic-ext has Ө and Ү.
const manrope = Manrope({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-manrope" });

export const metadata: Metadata = {
  title: "Бэйкерийн захиалга",
  description: "Арга хэмжээндээ зориулсан custom тортыг тогоочоос шууд захиалаарай",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // A saved choice wins; without one the CSS follows the device (prefers-color-scheme), so there is no flash either way.
  const theme = readTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="mn" className={`${manrope.variable}${theme ? ` ${theme}` : ""}`}>
      {/* Bottom padding: the fixed bottom navigation never covers the end of a page. */}
      <body className="min-h-screen pb-28 font-sans text-ink antialiased">
        {children}
        <BottomNav />
        <NavMotion />
      </body>
    </html>
  );
}
