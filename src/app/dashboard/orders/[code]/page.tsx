import type { Metadata } from "next";
import Link from "next/link";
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
    <article className="mx-auto max-w-2xl" data-testid="baker-order">
      <Link href="/dashboard/orders" className="text-sm text-stone-500 hover:text-stone-800">
        ← Захиалга
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-semibold" data-testid="order-code">
          {order.code}
        </h1>
        <StatusBadge status={order.status} audience="baker" />
      </div>
      <p className="mt-1 text-stone-600">{order.kind === "custom" ? "Custom торт" : "Бэлэн бүтээгдэхүүн"}</p>
      {order.closedReason && (
        <p className="mt-3 rounded-lg bg-stone-100 p-3 text-sm text-stone-700" data-testid="closed-reason">
          {order.closedReason}
        </p>
      )}

      {order.status === "awaiting_deposit" && order.depositDueAt && order.currentQuote && (
        <DepositDue dueAt={order.depositDueAt} deposit={order.currentQuote.deposit} audience="baker" />
      )}
      {order.currentQuote && <QuoteSummary quote={order.currentQuote} title={order.kind === "products" ? "Захиалгын дүн" : "Илгээсэн санал"} kind={order.kind} />}
      <OrderSummary order={order} audience="baker" />

      {canQuote && (
        <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="mb-3 font-semibold">{order.currentQuote ? "Саналаа шинэчлэх" : "Үнийн санал"}</h2>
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
        <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="mb-3 font-semibold">Хүлээж авах</h2>
          <AcceptProductsForm code={order.code} total={productsTotal} deposit={depositFor(productsTotal, depositPercent)} />
        </section>
      )}
      {order.status === "in_progress" && order.currentQuote && (
        <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="mb-3 font-semibold">Бэлэн болсон уу?</h2>
          <MarkReadyForm code={order.code} balance={order.currentQuote.total - order.currentQuote.deposit} />
        </section>
      )}
      {order.status === "awaiting_balance" && order.currentQuote && (
        <p className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" data-testid="balance-waiting">
          Захиалагч үлдэгдэл {formatMnt(order.currentQuote.total - order.currentQuote.deposit)}-ийг төлөхийг хүлээж байна. Төлөгдмөгц танд мэдэгдэл очно.
        </p>
      )}
      {order.status === "ready" && (
        <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="mb-3 font-semibold">Бүтэн төлөгдсөн — хүлээлгэж өгөх</h2>
          <HandOverForm code={order.code} />
        </section>
      )}
      {dispute && <DisputeStatus dispute={dispute} audience="baker" />}
      <PaymentHistory payments={payments} />
      {canDecline && (
        <section className="mt-4 rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="mb-3 font-semibold">Татгалзах</h2>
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
