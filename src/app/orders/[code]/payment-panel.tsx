import { formatMnt } from "@/lib/money";
import { ubMonthDayTime } from "@/lib/ub-time";
import type { InvoiceView } from "@/modules/payments";
import { canSimulatePayments } from "@/modules/payments";
import { InvoiceActions, OpenInvoice } from "./payment-controls";

/**
 * What the customer pays next: a button that asks for a QPay invoice, then its QR and the bank app links.
 * Amounts are the server's (the quote), never the page's.
 */
export function PaymentPanel({
  code,
  purpose,
  amount,
  invoice,
}: {
  code: string;
  purpose: "deposit" | "balance";
  amount: number;
  invoice: InvoiceView | null;
}) {
  const what = purpose === "deposit" ? "Урьдчилгаа" : "Үлдэгдэл";
  return (
    <section className="mt-4 rounded-lg border border-stone-200 bg-white p-4 text-sm" data-testid="payment-panel">
      <h2 className="font-semibold">
        {what} төлөх — {formatMnt(amount)}
      </h2>
      {!invoice ? (
        <OpenInvoice code={code} purpose={purpose} label={`${what} ${formatMnt(amount)} төлөх`} />
      ) : (
        <div className="mt-3 space-y-3" data-testid="invoice">
          {invoice.qrImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data: URL from QPay; next/image adds nothing here
            <img src={invoice.qrImage} alt={`QPay QR код, ${formatMnt(invoice.amount)}`} width={220} height={220} className="mx-auto rounded border border-stone-200" />
          ) : (
            <p className="rounded bg-stone-100 p-3 font-mono text-xs break-all text-stone-700" data-testid="invoice-qr-text">
              {invoice.qrText}
            </p>
          )}
          <p className="text-center text-stone-700">
            Банкны аппаараа QR кодыг уншуулж <span className="font-semibold" data-testid="invoice-amount">{formatMnt(invoice.amount)}</span> төлнө үү.
            <br />
            <span className="text-xs text-stone-500">{ubMonthDayTime(invoice.expiresAt)} хүртэл хүчинтэй.</span>
          </p>
          {invoice.links.length > 0 && (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Банкны аппаар төлөх">
              {invoice.links.map((l) => (
                <li key={l.link}>
                  <a href={l.link} className="flex flex-col items-center gap-1 rounded-lg border border-stone-200 p-2 text-center text-xs hover:bg-stone-50">
                    {/* eslint-disable-next-line @next/next/no-img-element -- bank logos come from QPay */}
                    <img src={l.logo} alt="" width={40} height={40} className="h-10 w-10 rounded" />
                    <span className="line-clamp-2">{l.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {invoice.shortUrl && (
            <p className="text-center">
              <a href={invoice.shortUrl} className="text-amber-800 underline">
                QPay-ээр нээх
              </a>
            </p>
          )}
          <InvoiceActions code={code} purpose={purpose} simulate={canSimulatePayments()} />
        </div>
      )}
    </section>
  );
}
