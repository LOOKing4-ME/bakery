import type { OrderStatus, Prisma } from "@prisma/client";
import { OrderStatus as Statuses } from "@prisma/client";
import { db } from "@/lib/db";
// Plain-module imports (not the barrels): this file also runs in tests, outside Next.
import { normalizeOrderCode } from "../custom-order/code";

// The admin's read-only view of orders (SPEC-platform-admin.md). Chats are not here: an admin reads a chat only through
// a dispute, where the reading is logged.

export const ADMIN_ORDERS_PER_PAGE = 50;

export interface AdminOrderRow {
  code: string;
  bakery: string;
  status: OrderStatus;
  eventDate: Date;
  createdAt: Date;
  disputed: boolean;
  customer: string;
  /** The current quote's total, else the calculator estimate or the items' sum; 0 when none. */
  total: number;
}

const estimateTotal = (e: unknown) => (e && typeof e === "object" && "total" in e && typeof e.total === "number" ? e.total : null);

/** Recent orders, newest first; `q` is an order code (any case, with or without the dash); `status` must be a real one. */
export async function listOrdersForAdmin(filter: { q?: string; status?: string; page?: number }) {
  const where: Prisma.OrderWhereInput = {};
  if (filter.q && filter.q.trim()) where.code = normalizeOrderCode(filter.q) ?? "—";
  if (filter.status && Object.hasOwn(Statuses, filter.status)) where.status = filter.status as OrderStatus;
  const total = await db.order.count({ where });
  const pages = Math.max(1, Math.ceil(total / ADMIN_ORDERS_PER_PAGE));
  const page = Math.min(Math.max(1, Math.trunc(filter.page ?? 1) || 1), pages);
  const rows = await db.order.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * ADMIN_ORDERS_PER_PAGE,
    take: ADMIN_ORDERS_PER_PAGE,
    select: {
      code: true,
      status: true,
      eventDate: true,
      createdAt: true,
      estimate: true,
      bakery: { select: { name: true } },
      customer: { select: { name: true } },
      currentQuote: { select: { total: true } },
      items: { select: { unitPrice: true, qty: true } },
      dispute: { select: { id: true } },
    },
  });
  return {
    items: rows.map((o) => ({
      code: o.code,
      bakery: o.bakery.name,
      status: o.status,
      eventDate: o.eventDate,
      createdAt: o.createdAt,
      disputed: o.dispute !== null,
      customer: o.customer.name,
      total: o.currentQuote?.total ?? estimateTotal(o.estimate) ?? o.items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0),
    })),
    page,
    pages,
  };
}

/** One order for an admin: status, history, quote, money and dispute. Never the chat or private photos. */
export async function orderForAdmin(rawCode: string) {
  const code = normalizeOrderCode(rawCode);
  if (!code) return null;
  const o = await db.order.findUnique({
    where: { code },
    include: {
      bakery: { select: { name: true, slug: true } },
      customer: { select: { name: true, phone: true } },
      currentQuote: true,
      events: { orderBy: { at: "asc" }, select: { from: true, to: true, at: true, reason: true } },
      invoices: { include: { payments: { include: { refunds: true } } }, orderBy: { createdAt: "asc" } },
      ledgerEntries: { orderBy: { at: "asc" }, select: { type: true, amount: true, at: true } },
      dispute: true,
    },
  });
  if (!o) return null;
  return {
    code: o.code,
    status: o.status,
    kind: o.kind,
    bakery: o.bakery.name,
    bakerySlug: o.bakery.slug,
    customerName: o.customer.name,
    customerPhone: o.customer.phone,
    eventDate: o.eventDate,
    closedReason: o.closedReason,
    quote: o.currentQuote ? { total: o.currentQuote.total, deposit: o.currentQuote.deposit } : null,
    events: o.events,
    payments: o.invoices.flatMap((i) =>
      i.payments.map((p) => ({
        purpose: i.purpose,
        amount: p.amount,
        paidAt: p.paidAt,
        late: p.late,
        refunds: p.refunds.map((r) => ({ amount: r.amount, status: r.status, bankRef: r.bankRef })),
      })),
    ),
    ledger: o.ledgerEntries,
    dispute: o.dispute ? { id: o.dispute.id, status: o.dispute.status, reason: o.dispute.reason } : null,
  };
}
