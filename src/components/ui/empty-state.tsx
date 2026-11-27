import type { ReactNode } from "react";

export function EmptyState({ children, ...rest }: { children: ReactNode; "data-testid"?: string }) {
  return (
    <div className="rounded-3xl bg-surface px-6 py-10 text-center text-muted" {...rest}>
      {children}
    </div>
  );
}
