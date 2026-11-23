import type { OrderKind, OrderStatus } from "@prisma/client";
import { customerStatus, orderProgress } from "@/modules/custom-order";

/** The card at the top of the customer's order: how far it is, in bars and in words. */
export function OrderProgress({ status, kind }: { status: OrderStatus; kind: OrderKind }) {
  const progress = orderProgress(status, kind);
  return (
    <section className="rounded-[1.625rem] bg-tint p-[18px]">
      {progress && (
        <>
          <div aria-hidden className="mb-3 flex gap-1">
            {progress.steps.map((step, i) => (
              <span key={step} className={`h-[7px] flex-1 rounded-full ${i < progress.at ? "bg-brand" : i === progress.at ? "bg-brand/60" : "bg-brand/15"}`} />
            ))}
          </div>
          <p className="text-sm font-bold text-muted" data-testid="order-step">
            {progress.at + 1}/{progress.steps.length} · {progress.steps[progress.at]}
          </p>
        </>
      )}
      <p className="text-[22px] font-extrabold leading-tight" data-testid="order-status">
        {customerStatus(status, kind)}
      </p>
    </section>
  );
}
