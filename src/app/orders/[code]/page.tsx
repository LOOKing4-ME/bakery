import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isOpen, chatOpen, loadOrderFor, readThread } from "@/modules/custom-order";
import { requireUser } from "@/modules/identity";
import { currentInvoice, paymentHistory } from "@/modules/payments";
import { CancelPaid } from "./payment-controls";
import { ReviewForm } from "./review-form";
import { DisputeForm } from "./dispute-form";
import { DisputeStatus } from "../dispute-status";
import { disputeFor, disputeWindowOpen } from "@/modules/platform-admin";
import { reviewFor } from "@/modules/reviews";
import { PaymentPanel } from "./payment-panel";
import { DepositDue, OrderHistory, OrderSummary, PaymentHistory, QuoteSummary } from "../order-summary";
import { OrderChat } from "../order-chat";
import { StatusBadge } from "../status-badge";
import { AcceptQuote, CancelOrder } from "./customer-controls";

type Props = { params: Promise<{ code: string }> };

export const metadata: Metadata = { title: "Захиалга" };

export default async function OrderDetailPage({ params }: Props) {
  const user = await requireUser();
  const loaded = await loadOrderFor(user, (await params).code);
  // Strangers and missing codes look the same. The тогооч's view of an order is /dashboard/orders/<code>.
  if (!loaded || loaded.as !== "customer") notFound();
  const { order } = loaded;
  const messages = await readThread(order, user.id);
  const payments = await paymentHistory(order.id);
  const review = order.status === "handed_over" ? await reviewFor(order.id) : null;
  const dispute = order.status === "handed_over" ? await disputeFor(order.id) : null;
  const now = new Date();

  return (
    <article data-testid="order-detail">
      <Link href="/orders" className="text-sm text-stone-500 hover:text-stone-800">
        ← Миний захиалга
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-semibold" data-testid="order-code">
          {order.code}
        </h1>
        <StatusBadge status={order.status} kind={order.kind} />
      </div>
      <p className="mt-1 text-stone-600">
        <Link href={`/b/${order.bakery.slug}`} className="font-medium text-amber-800 hover:underline">
          {order.bakery.name}
        </Link>{" "}
        · {order.kind === "custom" ? "Custom торт" : "Бэлэн бүтээгдэхүүн"}
      </p>
      {order.closedReason && (
        <p className="mt-3 rounded-lg bg-stone-100 p-3 text-sm text-stone-700" data-testid="closed-reason">
          {order.closedReason}
        </p>
      )}
      {order.status === "awaiting_deposit" && order.depositDueAt && order.currentQuote && (
        <>
          <DepositDue dueAt={order.depositDueAt} deposit={order.currentQuote.deposit} audience="customer" />
          <PaymentPanel code={order.code} purpose="deposit" amount={order.currentQuote.deposit} invoice={await currentInvoice(order.id, "deposit")} />
        </>
      )}
      {order.status === "awaiting_balance" && order.currentQuote && (
        <PaymentPanel
          code={order.code}
          purpose="balance"
          amount={order.currentQuote.total - order.currentQuote.deposit}
          invoice={await currentInvoice(order.id, "balance")}
        />
      )}
      {dispute && <DisputeStatus dispute={dispute} audience="customer" />}
      {order.status === "handed_over" && <ReviewForm code={order.code} existing={review} />}
      {order.currentQuote && <QuoteSummary quote={order.currentQuote} title={order.kind === "products" ? "Захиалгын дүн" : "Тогоочийн үнийн санал"} kind={order.kind} />}
      {order.status === "quoted" && order.currentQuote && (
        <AcceptQuote code={order.code} quoteId={order.currentQuote.id} deposit={order.currentQuote.deposit} />
      )}
      <OrderSummary order={order} audience="customer" />
      <PaymentHistory payments={payments} />
      <OrderHistory events={order.events} kind={order.kind} />
      <OrderChat code={order.code} messages={messages} open={chatOpen(order, new Date())} />
      {isOpen(order.status) && (
        <div className="mt-8">
          <CancelOrder code={order.code} />
        </div>
      )}
      {!dispute && disputeWindowOpen(order, now) && (
        <div className="mt-8">
          <DisputeForm code={order.code} />
        </div>
      )}
      {order.status === "in_progress" && order.currentQuote && (
        <div className="mt-8">
          <CancelPaid code={order.code} deposit={order.currentQuote.deposit} />
        </div>
      )}
    </article>
  );
}
