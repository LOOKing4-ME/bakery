import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionBar } from "@/components/ui/action-bar";
import { PageHeader } from "@/components/ui/page-header";
import { chatOpen, customerAction, isDone, isOpen, loadOrderFor, readThread } from "@/modules/custom-order";
import { formatMnt } from "@/lib/money";
import { requireUser } from "@/modules/identity";
import { currentInvoice, paymentHistory } from "@/modules/payments";
import { CancelPaid } from "./payment-controls";
import { ReviewForm } from "./review-form";
import { DisputeForm } from "./dispute-form";
import { DisputeStatus } from "../dispute-status";
import { disputeFor, disputeWindowOpen } from "@/modules/platform-admin";
import { reviewFor } from "@/modules/reviews";
import { PaymentFlow } from "./payment-flow";
import { InvoiceContents } from "./payment-panel";
import { ClearCart } from "./clear-cart";
import { DepositDue, OrderHistory, OrderSummary, PaymentHistory, QuoteSummary } from "../order-summary";
import { OrderChat } from "../order-chat";
import { OrderProgress } from "../order-progress";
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
  const action = customerAction(order.status, review !== null);
  const purpose: "deposit" | "balance" | null = action === "pay_deposit" ? "deposit" : action === "pay_balance" ? "balance" : null;
  const quote = order.currentQuote;
  const due = purpose && quote ? { purpose, amount: purpose === "deposit" ? quote.deposit : quote.total - quote.deposit } : null;
  const invoice = due && (await currentInvoice(order.id, due.purpose));

  return (
    <article data-testid="order-detail" className={action === "accept" || due ? "pb-32" : ""}>
      {order.kind === "products" && order.status === "awaiting_deposit" && <ClearCart slug={order.bakery.slug} />}
      {due && quote ? (
        <PayHero
          code={order.code}
          back={isDone(order.status) ? "/orders?tab=done" : "/orders"}
          purpose={due.purpose}
          amount={due.amount}
          total={quote.total}
          deposit={quote.deposit}
          bakery={order.bakery.name}
          what={order.kind === "custom" ? "Өөрийн торт" : "Бэлэн бүтээгдэхүүн"}
          when={`${order.eventDate.getUTCMonth() + 1} сарын ${order.eventDate.getUTCDate()} · ${order.fulfillment === "delivery" ? "Хүргүүлэх" : "Очиж авах"}`}
        />
      ) : (
        <PageHeader
          title={
            <span className="font-mono" data-testid="order-code">
              {order.code}
            </span>
          }
          back={{ href: isDone(order.status) ? "/orders?tab=done" : "/orders", label: "Захиалгууд руу буцах" }}
          action={
            <a href="#chat" aria-label="Чат" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-tint text-brand">
              <svg aria-hidden viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
                <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z" />
              </svg>
            </a>
          }
        />
      )}
      <div className={due ? "mt-8" : "mt-2"} id="details">
        <OrderProgress status={order.status} kind={order.kind} />
      </div>
      <p className="mt-3 text-muted">
        <Link href={`/b/${order.bakery.slug}`} className="inline-flex min-h-11 items-center text-lg font-extrabold text-brand">
          {order.bakery.name}
        </Link>{" "}
        · {order.kind === "custom" ? "Өөрийн торт" : "Бэлэн бүтээгдэхүүн"}
      </p>
      {order.closedReason && (
        <p className="mt-3 rounded-2xl bg-field p-3 text-sm text-ink" data-testid="closed-reason">
          {order.closedReason}
        </p>
      )}
      {order.status === "awaiting_deposit" && order.depositDueAt && order.currentQuote && (
        <DepositDue dueAt={order.depositDueAt} deposit={order.currentQuote.deposit} audience="customer" full={order.currentQuote.deposit === order.currentQuote.total} />
      )}
      {dispute && <DisputeStatus dispute={dispute} audience="customer" />}
      {order.status === "handed_over" && <ReviewForm code={order.code} existing={review} />}
      {order.currentQuote && (
        <QuoteSummary quote={order.currentQuote} title={order.kind === "products" ? "Захиалгын дүн" : "Тогоочийн үнийн санал"} kind={order.kind} />
      )}
      <OrderSummary order={order} audience="customer" />
      <PaymentHistory payments={payments} full={order.currentQuote !== null && order.currentQuote.deposit === order.currentQuote.total} />
      <OrderHistory events={order.events} kind={order.kind} />
      <OrderChat code={order.code} messages={messages} open={chatOpen(order, new Date())} />
      {isOpen(order.status) && (
        <div className="mt-6">
          <CancelOrder code={order.code} />
        </div>
      )}
      {!dispute && disputeWindowOpen(order, now) && (
        <div className="mt-6">
          <DisputeForm code={order.code} />
        </div>
      )}
      {order.status === "in_progress" && order.currentQuote && (
        <div className="mt-6">
          <CancelPaid code={order.code} deposit={order.currentQuote.deposit} />
        </div>
      )}
      {action === "accept" && order.currentQuote && (
        <ActionBar data-testid="main-action">
          <AcceptQuote code={order.code} quoteId={order.currentQuote.id} deposit={order.currentQuote.deposit} />
        </ActionBar>
      )}
      {/* Always here, so it is still mounted when the payment it waited for arrives. */}
      <PaymentFlow
        code={order.code}
        due={due}
        invoice={due && invoice ? <InvoiceContents code={order.code} purpose={due.purpose} invoice={invoice} /> : null}
        paid={payments.filter((p) => !p.late).map((p) => ({ purpose: p.purpose, amount: p.amount }))}
        full={quote !== null && quote.deposit === quote.total}
      />
    </article>
  );
}

/**
 * The top of an order the customer has to pay now (SPEC-design-v2.md, canvas "5 · Урьдчилгаа төлөх"): what was agreed,
 * the amount large, and a short summary. The pay button stays in the bar at the bottom; the full details follow below.
 */
function PayHero(p: {
  code: string;
  back: string;
  purpose: "deposit" | "balance";
  amount: number;
  total: number;
  deposit: number;
  bakery: string;
  what: string;
  when: string;
}) {
  const deposit = p.purpose === "deposit";
  const share = Math.round((p.deposit / p.total) * 100);
  // Ready-made products are paid in full at once (custom-order/products.ts).
  const full = deposit && p.deposit === p.total;
  return (
    <div className="flex flex-col gap-8 px-2 pt-3">
      <div className="flex items-center gap-4">
        <Link
          href={p.back}
          data-back=""
          aria-label="Захиалгууд руу буцах"
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-field"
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
        <span className="font-mono text-[15px] font-bold" data-testid="order-code">
          {p.code}
        </span>
      </div>
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          {full ? "Сагс бэлэн" : deposit ? "Үнэ тохирлоо" : "Тань бэлэн боллоо"}
        </p>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
          {full ? "Төлбөрөө төлөөд захиалгаа баталгаажуул" : deposit ? "Урьдчилгаагаа төлөөд захиалгаа баталгаажуул" : "Үлдэгдлээ төлөөд захиалгаа аваарай"}
        </h1>
        <p className="text-[15px] leading-relaxed text-muted">
          {full ? "Төлмөгц тогооч бэлтгэж эхэлнэ." : deposit ? "Төлмөгц тогооч тортыг тань хийж эхэлнэ." : "Төлсний дараа тогооч хүлээлгэж өгнө."}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm text-muted">{full ? "Төлөх дүн" : deposit ? `Урьдчилгаа (${share}%)` : "Үлдэгдэл"}</span>
        <span className="text-5xl font-extrabold leading-tight tracking-tight">{formatMnt(p.amount)}</span>
      </div>
      <div className="flex flex-col gap-3.5 rounded-3xl bg-surface px-6 py-5">
        <div className="flex flex-col gap-1">
          <span className="text-base font-bold">{p.bakery}</span>
          <span className="text-sm text-muted">{p.what}</span>
        </div>
        <div className="h-px bg-line" />
        <p className="flex justify-between gap-3 text-sm">
          <span className="text-muted">Огноо</span>
          <span className="font-semibold">{p.when}</span>
        </p>
        <p className="flex justify-between gap-3 text-sm">
          <span className="text-muted">Нийт үнэ</span>
          <span className="font-semibold">{formatMnt(p.total)}</span>
        </p>
        {deposit && !full && (
          <p className="flex justify-between gap-3 text-sm">
            <span className="text-muted">Үлдэгдэл (авахдаа)</span>
            <span className="font-semibold">{formatMnt(p.total - p.deposit)}</span>
          </p>
        )}
      </div>
      <a href="#details" className="-mt-4 self-center text-sm font-semibold">
        Захиалгын дэлгэрэнгүй
      </a>
    </div>
  );
}
