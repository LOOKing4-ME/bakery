import type { OrderStatus } from "@prisma/client";
import { BAKER_STATUS, CUSTOMER_STATUS, STATUS_TONE } from "@/modules/custom-order";

export function StatusBadge({ status, audience = "customer" }: { status: OrderStatus; audience?: "customer" | "baker" }) {
  return (
    <span data-testid="order-status" className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TONE[status]}`}>
      {(audience === "baker" ? BAKER_STATUS : CUSTOMER_STATUS)[status]}
    </span>
  );
}
