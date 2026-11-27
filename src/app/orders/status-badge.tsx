import type { OrderKind, OrderStatus } from "@prisma/client";
import { BAKER_STATUS, customerStatus, statusTone } from "@/modules/custom-order";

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
    <span data-testid="order-status" className={`inline-block rounded-full px-3 py-1 text-sm font-extrabold ${statusTone(status, audience)}`}>
      {audience === "baker" ? BAKER_STATUS[status] : customerStatus(status, kind)}
    </span>
  );
}

/** "2 шинэ мессеж" on an order row; nothing when everything is read. */
export function UnreadBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span data-testid="unread" className="inline-block rounded-full bg-danger px-3 py-1 text-sm font-extrabold text-on-brand">
      {count} шинэ мессеж
    </span>
  );
}
