import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { notFound } from "next/navigation";
import { depositFor, chatOpen, loadOrderFor, PAID_STATUSES, readThread } from "@/modules/custom-order";
import { requireRole } from "@/modules/identity";
import { getFulfillment } from "@/modules/storefront";
import { formatMnt } from "@/lib/money";
import { paymentHistory } from "@/modules/payments";
import { DepositDue, OrderHistory, OrderSummary, PaymentHistory, QuoteSummary } from "@/app/orders/order-summary";
import { OrderChat } from "@/app/orders/order-chat";
import { StatusBadge } from "@/app/orders/status-badge";
import { AcceptProductsForm, DeclineForm, QuoteForm } from "./baker-forms";
import { BakerCancelForm, HandOverForm, MarkReadyForm } from "./fulfil-forms";
import { DisputeStatus } from "@/app/orders/dispute-status";
import { disputeFor } from "@/modules/platform-admin";

type Props = { params: Promise<{ code: string }> };

export const metadata: Metadata = { title: "Захиалга" };

export default async function BakerOrderPage({ params }: Props) {
  const user = await requireRole("baker");
  const loaded = await loadOrderFor(user, (await params).code);
  // Another bakery's order, the тогооч's own order as a customer, or no such code: all 404.
  if (!loaded || loaded.as !== "baker") notFound();
  const { order } = loaded;
  const messages = await readThread(order, user.id);
  const payments = await paymentHistory(order.id);
  const dispute = order.status === "handed_over" ? await disputeFor(order.id) : null;
  const { depositPercent } = await getFulfillment(order.bakeryId);
  const estimate = (order.estimate as { total?: number } | null)?.total ?? null;
  const canQuote = order.kind === "custom" && (order.status === "requested" || order.status === "quoted");
  const canDecline = order.status === "requested" || order.status === "quoted";
  const canAcceptProducts = order.kind === "products" && order.status === "requested";
  const productsTotal = order.items.reduce((s, i) => s + i.unitPrice * i.qty, 0) + order.deliveryFee;

  return (
    <article data-testid="baker-order">
      {order.kind === "custom" && order.status === "requested" ? (
        // A new request (canvas "16 · Үнийн санал"): who and what, then the price.
        <div className="flex flex-col gap-8 px-2 pt-3">
          <div className="flex items-center justify-between">
            <Link
              href="/dashboard/orders"
              data-back=""
              aria-label="Захиалга руу буцах"
              className="flex size-11 items-center justify-center rounded-full border border-line bg-field"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </Link>
            <span className="text-sm font-semibold text-muted">Шинэ хүсэлт</span>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-[13px] font-bold uppercase tracking-wider text-muted">
              {order.customer.name} · <span data-testid="order-code">{order.code}</span>
            </p>
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Энэ тортонд үнэ санал болго</h1>
          </div>
        </div>
      ) : (
        <PageHeader
          title={
            <span className="font-mono" data-testid="order-code">
              {order.code}
            </span>
          }
          back={{ href: "/dashboard/orders", label: "Захиалга руу буцах" }}
          action={
            <a href="#chat" aria-label="Чат" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-tint text-brand">
              <svg aria-hidden viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
                <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z" />
              </svg>
            </a>
          }
        />
      )}
      {/* The new-request header already says what this is. */}
      {!(order.kind === "custom" && order.status === "requested") && (
        <>
          <StatusBadge status={order.status} audience="baker" />
          <p className="mt-1 text-muted">{order.kind === "custom" ? "Өөрийн торт" : "Бэлэн бүтээгдэхүүн"}</p>
        </>
      )}
      {order.closedReason && (
        <p className="mt-3 rounded-2xl bg-field p-3 text-sm text-ink" data-testid="closed-reason">
          {order.closedReason}
        </p>
      )}

      {order.status === "awaiting_deposit" && order.depositDueAt && order.currentQuote && (
        <DepositDue dueAt={order.depositDueAt} deposit={order.currentQuote.deposit} audience="baker" full={order.currentQuote.deposit === order.currentQuote.total} />
      )}
      {order.currentQuote && (
        <QuoteSummary quote={order.currentQuote} title={order.kind === "products" ? "Захиалгын дүн" : "Илгээсэн санал"} kind={order.kind} />
      )}
      <OrderSummary order={order} audience="baker" />

      {canQuote && (
        <section className="mt-6 rounded-3xl bg-surface shadow-card p-4">
          <h2 className="mb-3 text-lg font-extrabold">{order.currentQuote ? "Саналаа шинэчлэх" : "Үнийн санал"}</h2>
          <QuoteForm
            code={order.code}
            estimate={estimate}
            initialPrice={order.currentQuote?.cakePrice ?? estimate ?? 0}
            deliveryFee={order.deliveryFee}
            depositPercent={depositPercent}
            requote={Boolean(order.currentQuote)}
          />
        </section>
      )}
      {canAcceptProducts && (
        <section className="mt-6 rounded-3xl bg-surface shadow-card p-4">
          <h2 className="mb-3 text-lg font-extrabold">Хүлээж авах</h2>
          <AcceptProductsForm code={order.code} total={productsTotal} deposit={depositFor(productsTotal, depositPercent)} />
        </section>
      )}
      {order.status === "in_progress" && order.currentQuote && (
        <section className="mt-6 rounded-3xl bg-surface shadow-card p-4">
          <h2 className="mb-3 text-lg font-extrabold">Бэлэн болсон уу?</h2>
          <MarkReadyForm code={order.code} balance={order.currentQuote.total - order.currentQuote.deposit} />
        </section>
      )}
      {order.status === "awaiting_balance" && order.currentQuote && (
        <p className="mt-6 rounded-3xl bg-warn-soft p-4 text-[15px] text-warn" data-testid="balance-waiting">
          Захиалагч үлдэгдэл {formatMnt(order.currentQuote.total - order.currentQuote.deposit)}-ийг төлөхийг хүлээж байна. Төлөгдмөгц танд мэдэгдэл
          очно.
        </p>
      )}
      {order.status === "ready" && (
        <section className="mt-6 rounded-3xl bg-surface shadow-card p-4">
          <h2 className="mb-3 text-lg font-extrabold">Бүтэн төлөгдсөн — хүлээлгэж өгөх</h2>
          <HandOverForm code={order.code} />
        </section>
      )}
      {dispute && <DisputeStatus dispute={dispute} audience="baker" />}
      <PaymentHistory payments={payments} full={order.currentQuote !== null && order.currentQuote.deposit === order.currentQuote.total} />
      {canDecline && (
        <section className="mt-4 rounded-3xl bg-surface shadow-card p-4">
          <h2 className="mb-3 text-lg font-extrabold">Татгалзах</h2>
          <DeclineForm code={order.code} />
        </section>
      )}

      {PAID_STATUSES.includes(order.status) && (
        <div className="mt-6">
          <BakerCancelForm code={order.code} paid={payments.filter((p) => !p.late).reduce((s, p) => s + p.amount, 0)} />
        </div>
      )}
      <OrderHistory events={order.events} kind={order.kind} />
      <OrderChat code={order.code} messages={messages} open={chatOpen(order, new Date())} />
    </article>
  );
}
