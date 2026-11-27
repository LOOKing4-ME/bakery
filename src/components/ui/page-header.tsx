import Link from "next/link";
import type { ReactNode } from "react";

type Props = { title: ReactNode; back?: { href: string; label: string }; action?: ReactNode };

/** The top row of an inner page: a round back button, the title and an optional action. */
export function PageHeader({ title, back, action }: Props) {
  return (
    <header className="flex min-h-14 items-center gap-2">
      {back && (
        <Link href={back.href} data-back="" aria-label={back.label} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-field hover:bg-tint">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </Link>
      )}
      <h1 className="min-w-0 flex-1 text-[26px] font-extrabold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
      {action}
    </header>
  );
}
