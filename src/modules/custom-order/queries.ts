import type { OrderKind, OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { expireDueOrders } from "./expiry";

export type CustomerOrderRow = {
  code: string;
  kind: OrderKind;
  status: OrderStatus;
  eventDate: Date;
  createdAt: Date;
  bakeryName: string;
  /** The current quote's total, else the calculator estimate (custom) or the items' sum (products). */
  total: number;
};

const estimateTotal = (estimate: unknown) =>
  estimate && typeof estimate === "object" && "total" in estimate && typeof estimate.total === "number" ? estimate.total : 0;

/** "Миний захиалга": the customer's orders, newest first. Due open orders are expired before listing. */
export async function listCustomerOrders(customerId: string, now: Date = new Date()): Promise<CustomerOrderRow[]> {
  await expireDueOrders({ customerId }, now);
  const orders = await db.order.findMany({
    where: { customerId },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      code: true,
      kind: true,
      status: true,
      eventDate: true,
      createdAt: true,
      estimate: true,
      deliveryFee: true,
      bakery: { select: { name: true } },
      currentQuote: { select: { total: true } },
      items: { select: { unitPrice: true, qty: true } },
    },
  });
  return orders.map((o) => ({
    code: o.code,
    kind: o.kind,
    status: o.status,
    eventDate: o.eventDate,
    createdAt: o.createdAt,
    bakeryName: o.bakery.name,
    total:
      o.currentQuote?.total ??
      (o.kind === "custom" ? estimateTotal(o.estimate) : o.items.reduce((s, i) => s + i.unitPrice * i.qty, 0)),
  }));
}
