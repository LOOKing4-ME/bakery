"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const SOLID_AFTER_PX = 230; // the cover has scrolled off

/** The back button over the cover; once the cover is gone, a thin bar with the bakery's name. */
export function TopBar({ name }: { name: string }) {
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > SOLID_AFTER_PX);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="sticky top-0 z-30 h-0">
      <div
        data-testid="bakery-bar"
        data-solid={solid}
        className={`flex h-[68px] items-center gap-3 px-3 transition-colors duration-200 motion-reduce:transition-none ${solid ? "bg-page shadow-card" : ""}`}
      >
        <Link href="/" data-back="" aria-label="Нүүр хуудас руу буцах" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface text-brand-deep shadow-card">
          <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </Link>
        {/* The page's own heading has the name; this copy is only for the eye. */}
        <span aria-hidden className={`min-w-0 truncate text-lg font-extrabold transition-opacity duration-200 motion-reduce:transition-none ${solid ? "opacity-100" : "opacity-0"}`}>
          {name}
        </span>
      </div>
    </div>
  );
}
