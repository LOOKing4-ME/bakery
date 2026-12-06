import type { Dispute } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { type UploadError, processUpload } from "@/lib/images/process";
import { imageStore } from "@/lib/images/store";
import { formatMnt } from "@/lib/money";
import { type Result, err, ok } from "@/lib/result";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { type Viewer, loadOrderFor } from "../custom-order/access";
import { notifyBakeryOwner, notifyUser } from "../notifications/notify";
import { sendRefunds } from "../payments/confirm";
import { type PaymentGateway, paymentGateway } from "../payments/gateway";
import { PAYOUT_HOLD_HOURS, signed } from "../payments/ledger";

export const DISPUTE_LIMITS = { reasonMin: 10, reasonMax: 1000, images: 3, resolutionMin: 5, resolutionMax: 500 } as const;

export type Admin = { id: string; label: string };

export type OpenDisputeError = "NOT_FOUND" | "INVALID_INPUT" | "WINDOW_CLOSED" | "ALREADY_OPENED" | "TOO_MANY_IMAGES" | UploadError;

const reasonInput = z.object({ reason: z.string().trim().min(DISPUTE_LIMITS.reasonMin).max(DISPUTE_LIMITS.reasonMax) });

/** The dispute on an order, if any (both order pages and the admin pages show it). */
export const disputeFor = (orderId: string): Promise<Dispute | null> => db.dispute.findUnique({ where: { orderId } });

/** Whether the customer may still open a dispute: handed over less than 48 hours ago (the payout hold). */
export function disputeWindowOpen(order: { status: string; handedOverAt: Date | null }, now: Date): boolean {
  return order.status === "handed_over" && order.handedOverAt !== null && now.getTime() < order.handedOverAt.getTime() + PAYOUT_HOLD_HOURS * 3_600_000;
}

/**
 * The customer reports a problem with a handed-over order, within 48 hours. Photos go to the private store. From now
 * until an admin decides, the order's money is held (payments' bakeryBalance).
 */
export async function openDispute(
  viewer: Viewer,
  code: string,
  input: unknown,
  images: Uint8Array[] = [],
  now: Date = new Date(),
): Promise<Result<{ id: string }, OpenDisputeError>> {
  const loaded = await loadOrderFor(viewer, code, now);
  if (!loaded || loaded.as !== "customer") return err("NOT_FOUND");
  const { order } = loaded;
  if (!disputeWindowOpen(order, now)) return err("WINDOW_CLOSED");
  const parsed = reasonInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  if (images.length > DISPUTE_LIMITS.images) return err("TOO_MANY_IMAGES");
  if (await disputeFor(order.id)) return err("ALREADY_OPENED");

  const processed: Buffer[] = [];
  for (const image of images) {
    const r = await processUpload(image);
    if (!r.ok) return r;
    processed.push(r.value.bytes);
  }
  const store = imageStore("private");
  const imageKeys = await Promise.all(processed.map((bytes) => store.put(bytes)));
  let dispute: Dispute;
  try {
    dispute = await db.dispute.create({ data: { orderId: order.id, customerId: viewer.id, reason: parsed.data.reason, imageKeys, createdAt: now } });
  } catch (e) {
    await Promise.all(imageKeys.map((k) => store.delete(k)));
    if (e instanceof Error && "code" in e && (e as { code?: string }).code === "P2002") return err("ALREADY_OPENED");
    throw e;
  }

  await notifyBakeryOwner(
    order.bakeryId,
    `${order.code} захиалгад захиалагч асуудал мэдэгдлээ. Админ шалгаж байна; шийдвэр гартал мөнгө хүлээгдэнэ.`,
    `/dashboard/orders/${order.code}`,
  );
  return ok({ id: dispute.id });
}

export type ResolveError = "NOT_FOUND" | "INVALID_INPUT" | "ALREADY_RESOLVED";

const resolveInput = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("full"), reason: z.string().trim().min(DISPUTE_LIMITS.resolutionMin).max(DISPUTE_LIMITS.resolutionMax) }),
  z.object({ outcome: z.literal("reject"), reason: z.string().trim().min(DISPUTE_LIMITS.resolutionMin).max(DISPUTE_LIMITS.resolutionMax) }),
  z.object({
    outcome: z.literal("partial"),
    amount: z.string().trim().regex(/^\d{1,9}$/).transform(Number),
    reason: z.string().trim().min(DISPUTE_LIMITS.resolutionMin).max(DISPUTE_LIMITS.resolutionMax),
  }),
]);

const STATUS = { full: "refunded", partial: "partially_refunded", reject: "rejected" } as const;

/**
 * An admin decides a dispute: refund in full (through QPay), refund part (by hand at the bank: `manual` refunds,
 * balance payment first), or reject (the money goes to the тогооч). One decision, under the order's payment lock,
 * with its refunds, ledger rows and audit row in one transaction; QPay is called after commit.
 */
export async function resolveDispute(
  admin: Admin,
  disputeId: string,
  input: unknown,
  now: Date = new Date(),
  gateway: PaymentGateway = paymentGateway(),
): Promise<Result<{ refunded: number }, ResolveError>> {
  const parsed = resolveInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const decision = parsed.data;
  const dispute = await db.dispute.findUnique({ where: { id: disputeId }, include: { order: true } });
  if (!dispute) return err("NOT_FOUND");
  const order = dispute.order;

  const result = await db.$transaction(
    async (tx): Promise<Result<{ refunded: number; queued: string[] }, ResolveError>> => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invoice:${order.id}`}))`;
      if ((await tx.dispute.findUniqueOrThrow({ where: { id: disputeId } })).status !== "open") return err("ALREADY_RESOLVED");

      // What can still go back: each non-late payment less what was already refunded from it. Balance first.
      const payments = await tx.payment.findMany({
        where: { invoice: { orderId: order.id }, late: false },
        include: { invoice: { select: { purpose: true } }, refunds: { select: { amount: true } } },
      });
      const open = payments
        .map((p) => ({ id: p.id, purpose: p.invoice.purpose, left: p.amount - p.refunds.reduce((s, r) => s + r.amount, 0), whole: p.refunds.length === 0 }))
        .filter((p) => p.left > 0)
        .sort((a, b) => (a.purpose === b.purpose ? 0 : a.purpose === "balance" ? -1 : 1));
      const refundable = open.reduce((s, p) => s + p.left, 0);

      let amount = 0;
      if (decision.outcome === "full") amount = refundable;
      if (decision.outcome === "partial") {
        if (decision.amount <= 0 || decision.amount > refundable) return err("INVALID_INPUT");
        amount = decision.amount;
      }

      const { count } = await tx.dispute.updateMany({
        where: { id: disputeId, status: "open" },
        data: { status: STATUS[decision.outcome], resolution: decision.reason, refundAmount: amount, resolvedById: admin.id, resolvedAt: now },
      });
      if (count === 0) return err("ALREADY_RESOLVED");

      const queued: string[] = [];
      let left = amount;
      for (const p of open) {
        if (left === 0) break;
        const part = Math.min(left, p.left);
        left -= part;
        // QPay refunds a whole payment only: anything less is paid back by hand.
        const viaQPay = decision.outcome === "full" && p.whole && part === p.left;
        const refund = await tx.refund.create({
          data: { paymentId: p.id, amount: part, reason: `Маргаан: ${decision.reason}`, status: viaQPay ? "pending" : "manual", disputeId },
        });
        await tx.ledgerEntry.create({
          data: { bakeryId: order.bakeryId, orderId: order.id, type: "refund", amount: signed("refund", part), refundId: refund.id, at: now },
        });
        if (viaQPay) queued.push(refund.id);
      }
      await tx.adminAction.create({
        data: {
          adminId: admin.id,
          adminLabel: admin.label,
          bakeryId: order.bakeryId,
          action: "resolve_dispute",
          reason: decision.reason,
          detail: `${order.code} ${decision.outcome} ${amount}`,
          createdAt: now,
        },
      });
      return ok({ refunded: amount, queued });
    },
    { maxWait: 10_000, timeout: 30_000 },
  );
  if (!result.ok) return result;

  await sendRefunds(result.value.queued, gateway);
  const sum = formatMnt(result.value.refunded);
  const toCustomer = {
    full: `${order.code}: маргааныг шийдлээ — төлсөн ${sum}-ийг буцаана. ${decision.reason}`,
    partial: `${order.code}: маргааныг шийдлээ — ${sum}-ийг буцаана; админ тантай холбогдож дансаа тодруулна. ${decision.reason}`,
    reject: `${order.code}: маргааныг шийдлээ — буцаалт хийгдэхгүй. ${decision.reason}`,
  }[decision.outcome];
  const toBaker = {
    full: `${order.code}: маргааныг шийдлээ — захиалагчид бүтэн ${sum} буцаалаа. ${decision.reason}`,
    partial: `${order.code}: маргааныг шийдлээ — захиалагчид ${sum} буцаана, үлдсэн нь танд шилжинэ. ${decision.reason}`,
    reject: `${order.code}: маргааныг шийдлээ — мөнгө танд шилжинэ. ${decision.reason}`,
  }[decision.outcome];
  await notifyUser(order.customerId, toCustomer, `/orders/${order.code}`);
  await notifyBakeryOwner(order.bakeryId, toBaker, `/dashboard/orders/${order.code}`);
  return ok({ refunded: result.value.refunded });
}

export interface DisputeRow {
  id: string;
  code: string;
  bakery: string;
  status: Dispute["status"];
  createdAt: Date;
}

/** All disputes for the admin list: open ones first, then newest. */
export async function listDisputes(): Promise<DisputeRow[]> {
  const rows = await db.dispute.findMany({
    orderBy: [{ createdAt: "desc" }],
    take: 200,
    include: { order: { select: { code: true, bakery: { select: { name: true } } } } },
  });
  return rows
    .map((d) => ({ id: d.id, code: d.order.code, bakery: d.order.bakery.name, status: d.status, createdAt: d.createdAt }))
    .sort((a, b) => Number(b.status === "open") - Number(a.status === "open"));
}

/**
 * Everything an admin needs to decide a dispute, chat included. Reading a chat is logged (view_order_chat), and it
 * marks nothing read for the two sides.
 */
export async function disputeDetail(admin: Admin, disputeId: string, now: Date = new Date()) {
  const dispute = await db.dispute.findUnique({
    where: { id: disputeId },
    include: {
      order: {
        include: {
          bakery: { select: { id: true, name: true, slug: true } },
          customer: { select: { name: true } },
          currentQuote: true,
          messages: { orderBy: { createdAt: "asc" }, select: { body: true, imageKeys: true, createdAt: true, senderId: true } },
        },
      },
    },
  });
  if (!dispute) return null;
  const { order } = dispute;
  const paid = await db.payment.aggregate({ where: { invoice: { orderId: order.id }, late: false }, _sum: { amount: true } });
  await db.adminAction.create({
    data: { adminId: admin.id, adminLabel: admin.label, bakeryId: order.bakery.id, action: "view_order_chat", detail: order.code, createdAt: now },
  });
  return {
    dispute,
    order: {
      code: order.code,
      bakery: order.bakery.name,
      bakerySlug: order.bakery.slug,
      customerName: order.customer.name,
      status: order.status,
      handedOverAt: order.handedOverAt,
      total: order.currentQuote?.total ?? null,
      paid: paid._sum.amount ?? 0,
    },
    messages: order.messages.map((m) => ({
      body: m.body,
      imageKeys: m.imageKeys,
      createdAt: m.createdAt,
      from: m.senderId === order.customerId ? ("customer" as const) : ("baker" as const),
    })),
  };
}
