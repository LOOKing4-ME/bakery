import type { OrderKind, OrderStatus } from "@prisma/client";
import { BAKER_STATUS, STATUS_TONE, customerStatus } from "@/modules/custom-order";

export function StatusBadge({
  status,
  kind = "custom",
  audience = "customer",
}: {
  status: OrderStatus;
  kind?: OrderKind;
  audience?: "customer" | "baker";
}) {
  return (
    <span data-testid="order-status" className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TONE[status]}`}>
      {audience === "baker" ? BAKER_STATUS[status] : customerStatus(status, kind)}
    </span>
  );
}

/** "2 шинэ мессеж" on an order row; nothing when everything is read. */
export function UnreadBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span data-testid="unread" className="inline-block rounded-full bg-red-600 px-2 py-0.5 text-xs font-medium text-white">
      {count} шинэ мессеж
    </span>
  );
}
