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
