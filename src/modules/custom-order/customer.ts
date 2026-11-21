import { db } from "@/lib/db";
import { formatMnt } from "@/lib/money";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { notifyBakeryOwner, notifyUser } from "@/modules/identity/notices";
import { type Viewer, loadOrderFor } from "./access";
import { transition } from "./state";

export type CustomerOrderError = "NOT_FOUND" | "INVALID_TRANSITION" | "QUOTE_CHANGED" | "CONFLICT";

/** The order if the viewer is its customer; NOT_FOUND otherwise. Due orders expire here first. */
async function ownOrder(viewer: Viewer, code: string, now: Date) {
  const loaded = await loadOrderFor(viewer, code, now);
  return loaded?.as === "customer" ? loaded.order : null;
}

const ubTime = (d: Date) =>
  new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);

/**
 * The customer accepts the quote they were looking at. If the тогооч replaced it in the meantime the
 * answer is QUOTE_CHANGED, so nobody agrees to a price they have not seen. Starts the 24-hour deposit window.
 */
export async function acceptQuote(
  viewer: Viewer,
  code: string,
  quoteId: string,
  now: Date = new Date(),
): Promise<Result<{ depositDueAt: Date }, CustomerOrderError>> {
  const order = await ownOrder(viewer, code, now);
  if (!order) return err("NOT_FOUND");
  const t = transition(order, "customer", "accept", now);
  if (!t.ok) return err("INVALID_TRANSITION");
  if (!order.currentQuote || order.currentQuoteId !== quoteId) return err("QUOTE_CHANGED");
  const depositDueAt = t.value.depositDueAt!;

  const changed = await db.$transaction(async (tx) => {
    // Locks the row; a concurrent re-quote either already moved currentQuoteId (we match nothing)
    // or waits and then finds the order no longer quoted.
    const { count } = await tx.order.updateMany({
      where: { id: order.id, status: "quoted", currentQuoteId: quoteId },
      data: { status: "awaiting_deposit", depositDueAt },
    });
    if (count === 0) return false;
    await tx.orderEvent.create({ data: { orderId: order.id, from: "quoted", to: "awaiting_deposit", actorId: viewer.id, at: now } });
    return true;
  });
  if (!changed) {
    const current = await db.order.findUnique({ where: { id: order.id }, select: { status: true, currentQuoteId: true } });
    return err(current?.status === "quoted" && current.currentQuoteId !== quoteId ? "QUOTE_CHANGED" : "CONFLICT");
  }

  const deposit = formatMnt(order.currentQuote.deposit);
  await notifyUser(
    order.customerId,
    `${order.bakery.name}: ${order.code} захиалгын саналыг зөвшөөрлөө. Урьдчилгаа ${deposit}-ийг ${ubTime(depositDueAt)}-аас өмнө төлнө үү.`,
  );
  await notifyBakeryOwner(order.bakeryId, `${order.code} захиалгын саналыг захиалагч зөвшөөрлөө. Урьдчилгаа ${deposit} хүлээж байна.`);
  return ok({ depositDueAt });
}

/** The customer cancels before paying anything (any open status, awaiting deposit included). */
export async function cancelOrder(viewer: Viewer, code: string, now: Date = new Date()): Promise<Result<null, CustomerOrderError>> {
  const order = await ownOrder(viewer, code, now);
  if (!order) return err("NOT_FOUND");
  const t = transition(order, "customer", "cancel", now);
  if (!t.ok) return err("INVALID_TRANSITION");

  const changed = await db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: "cancelled", closedAt: now, closedReason: "Захиалагч цуцалсан" },
    });
    if (count === 0) return false;
    await tx.orderEvent.create({ data: { orderId: order.id, from: order.status, to: "cancelled", actorId: viewer.id, at: now } });
    return true;
  });
  if (!changed) return err("CONFLICT");

  await notifyBakeryOwner(order.bakeryId, `${order.code} захиалгыг захиалагч цуцаллаа.`);
  return ok(null);
}
