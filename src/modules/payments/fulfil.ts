import type { PaymentPurpose } from "@prisma/client";
import { db } from "@/lib/db";
import { formatMnt } from "@/lib/money";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { type Viewer, loadOrderFor } from "../custom-order/access";
import { transition } from "../custom-order/state";
import { notifyUser } from "../notifications/notify";

export type FulfilError = "NOT_FOUND" | "INVALID_TRANSITION" | "CONFLICT";

/** The order if the viewer is the тогооч of its bakery; NOT_FOUND otherwise. */
async function bakerOrder(viewer: Viewer, code: string, now: Date) {
  const loaded = await loadOrderFor(viewer, code, now);
  return loaded?.as === "baker" ? loaded.order : null;
}

/**
 * The тогооч marks a paid order ready. With a balance left the customer is asked to pay it online
 * (awaiting_balance); with none (100% deposit) the order is ready at once.
 */
export async function markReady(
  viewer: Viewer,
  code: string,
  now: Date = new Date(),
): Promise<Result<{ status: "awaiting_balance" | "ready" }, FulfilError>> {
  const order = await bakerOrder(viewer, code, now);
  if (!order) return err("NOT_FOUND");
  const quote = order.currentQuote;
  const balance = quote ? quote.total - quote.deposit : undefined;
  const t = transition({ ...order, balance }, "baker", "markReady", now);
  if (!t.ok || !quote || balance === undefined) return err("INVALID_TRANSITION");

  const moved = await db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({ where: { id: order.id, status: t.value.from }, data: { status: t.value.to } });
    if (count === 0) return false;
    await tx.orderEvent.create({ data: { orderId: order.id, from: t.value.from, to: t.value.to, actorId: viewer.id, at: now } });
    return true;
  });
  if (!moved) return err("CONFLICT");

  const text =
    t.value.to === "awaiting_balance"
      ? `${order.bakery.name}: ${order.code} захиалга бэлэн боллоо. Үлдэгдэл ${formatMnt(balance)}-ийг төлсний дараа хүлээлгэж өгнө.`
      : `${order.bakery.name}: ${order.code} захиалга бэлэн боллоо.`;
  await notifyUser(order.customerId, text, `/orders/${order.code}`);
  return ok({ status: t.value.to as "awaiting_balance" | "ready" });
}

/** The тогооч hands over a fully paid order. The 48-hour payout hold counts from now. */
export async function handOver(viewer: Viewer, code: string, now: Date = new Date()): Promise<Result<null, FulfilError>> {
  const order = await bakerOrder(viewer, code, now);
  if (!order) return err("NOT_FOUND");
  const t = transition(order, "baker", "handOver", now);
  if (!t.ok) return err("INVALID_TRANSITION");

  const moved = await db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: order.id, status: "ready" },
      data: { status: "handed_over", handedOverAt: now, closedAt: now },
    });
    if (count === 0) return false;
    await tx.orderEvent.create({ data: { orderId: order.id, from: "ready", to: "handed_over", actorId: viewer.id, at: now } });
    return true;
  });
  if (!moved) return err("CONFLICT");

  await notifyUser(order.customerId, `${order.bakery.name}: ${order.code} захиалгыг хүлээлгэж өглөө. Баярлалаа!`, `/orders/${order.code}`);
  return ok(null);
}

export interface PaymentLine {
  purpose: PaymentPurpose;
  amount: number;
  paidAt: Date;
  late: boolean;
  refunded: boolean;
}

/** What was paid on an order, oldest first, for both sides' order pages. */
export async function paymentHistory(orderId: string): Promise<PaymentLine[]> {
  const rows = await db.payment.findMany({
    where: { invoice: { orderId } },
    orderBy: { paidAt: "asc" },
    include: { invoice: { select: { purpose: true } }, refunds: { select: { status: true } } },
  });
  return rows.map((p) => ({
    purpose: p.invoice.purpose,
    amount: p.amount,
    paidAt: p.paidAt,
    late: p.late,
    refunded: p.refunds.some((r) => r.status === "done"),
  }));
}
