import type { Metadata } from "next";
import { BottomNav } from "./bottom-nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Бэйкерийн захиалга",
  description: "Арга хэмжээндээ зориулсан custom тортыг тогоочоос шууд захиалаарай",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="mn">
      {/* Bottom padding: the floating bottom navigation never covers the end of a page. */}
      <body className="min-h-screen bg-stone-50 pb-28 text-stone-900 antialiased">
        {children}
        <BottomNav />
      </body>
    </html>
  );
}
