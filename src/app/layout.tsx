import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import { BottomNav } from "./bottom-nav";
import { NavMotion } from "./nav-motion";
import "./globals.css";

// Downloaded at build time and served by us; the visitor's browser never contacts Google. cyrillic-ext has Ө and Ү.
const nunito = Nunito({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-nunito" });

export const metadata: Metadata = {
  title: "Бэйкерийн захиалга",
  description: "Арга хэмжээндээ зориулсан custom тортыг тогоочоос шууд захиалаарай",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="mn" className={nunito.variable}>
      {/* Bottom padding: the fixed bottom navigation never covers the end of a page. */}
      <body className="min-h-screen bg-page pb-28 font-sans text-ink antialiased">
        {children}
        <BottomNav />
        <NavMotion />
      </body>
    </html>
  );
}
