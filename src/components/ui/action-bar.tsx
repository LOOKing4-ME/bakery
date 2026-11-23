import type { ReactNode } from "react";

/** The page's main action, fixed just above the bottom navigation. The page needs `pb-28` or so of its own. */
export function ActionBar({ children, ...rest }: { children: ReactNode; "data-testid"?: string }) {
  return (
    <div className="fixed inset-x-0 bottom-nav z-30" {...rest}>
      <div className="mx-auto max-w-md bg-page px-4 py-2.5 shadow-bar">{children}</div>
    </div>
  );
}
