import type { OrderStatus } from "@prisma/client";
import { CUSTOMER_STATUS, STATUS_TONE } from "@/modules/custom-order";

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span data-testid="order-status" className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TONE[status]}`}>
      {CUSTOMER_STATUS[status]}
    </span>
  );
}
