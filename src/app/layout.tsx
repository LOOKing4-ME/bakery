import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Бэйкерийн захиалга",
  description: "Арга хэмжээндээ зориулсан custom тортыг тогоочоос шууд захиалаарай",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="mn">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">{children}</body>
    </html>
  );
}
