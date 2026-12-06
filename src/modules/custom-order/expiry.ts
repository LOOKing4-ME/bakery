import type { OrderKind, OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { isDue, ubToday } from "./rules";
import { OPEN_STATUSES, transition } from "./state";

type Expirable = { id: string; kind: OrderKind; status: OrderStatus; eventDate: Date; depositDueAt: Date | null };

/**
 * Lazy expiry: closes an open order whose time has run out, the moment someone looks at it (no cron).
 * Optimistic: only the request that still sees the old status writes the event, so it is never doubled.
 * Returns true when this call expired the order.
 */
export async function expireIfDue(order: Expirable, now: Date): Promise<boolean> {
  if (!isDue(order, now)) return false;
  const t = transition(order, "system", "expire", now);
  if (!t.ok) return false;
  const reason =
    order.eventDate.getTime() < ubToday(now).getTime() ? "Арга хэмжээний өдөр өнгөрсөн" : "Урьдчилгаа 24 цагийн дотор төлөгдөөгүй";

  return db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: "expired", closedAt: now, closedReason: reason },
    });
    if (count === 0) return false;
    await tx.orderEvent.create({ data: { orderId: order.id, from: order.status, to: "expired", actorId: null, reason, at: now } });
    return true;
  });
}

/** Expires every due open order matching `where` (a customer's or a bakery's), before listing them. */
export async function expireDueOrders(where: { customerId?: string; bakeryId?: string }, now: Date): Promise<void> {
  const due = await db.order.findMany({
    where: {
      ...where,
      status: { in: [...OPEN_STATUSES] },
      OR: [{ eventDate: { lt: ubToday(now) } }, { status: "awaiting_deposit", depositDueAt: { lte: now } }],
    },
    select: { id: true, kind: true, status: true, eventDate: true, depositDueAt: true },
  });
  for (const order of due) await expireIfDue(order, now);
}
