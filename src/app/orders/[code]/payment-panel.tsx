import { ubMonthDayTime } from "@/lib/ub-time";
import type { InvoiceView } from "@/modules/payments";
import { canSimulatePayments } from "@/modules/payments";
import { InvoiceActions } from "./payment-controls";

/** An open QPay invoice: the bank apps first, the QR (for paying from another phone) folded away. */
export function InvoiceContents({ code, purpose, invoice }: { code: string; purpose: "deposit" | "balance"; invoice: InvoiceView }) {
  const hasApps = invoice.links.length > 0;
  return (
    <div className="space-y-4" data-testid="invoice">
      <p className="text-center text-sm text-muted">{ubMonthDayTime(invoice.expiresAt)} хүртэл хүчинтэй</p>

      {hasApps && (
        <>
          <h3 className="text-[17px] font-extrabold">Банкны аппаа сонгоно уу</h3>
          <ul className="grid grid-cols-3 gap-2.5" aria-label="Банкны аппаар төлөх">
            {invoice.links.map((l) => (
              <li key={l.link}>
                <a href={l.link} className="flex min-h-[82px] flex-col items-center justify-center gap-1 rounded-[1.25rem] bg-surface p-2 text-center text-xs font-bold">
                  {/* eslint-disable-next-line @next/next/no-img-element -- bank logos come from QPay */}
                  <img src={l.logo} alt="" width={40} height={40} className="size-10 rounded-xl" />
                  <span className="line-clamp-2">{l.name}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}

      <details open={!hasApps} className="rounded-3xl bg-tint">
        <summary className="flex min-h-12 cursor-pointer items-center justify-center rounded-3xl font-extrabold text-brand">QR код</summary>
        <div className="px-4 pb-4 text-center">
          {invoice.qrImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data: URL from QPay; next/image adds nothing here
            <img src={invoice.qrImage} alt="QPay QR код" width={220} height={220} className="mx-auto rounded-2xl bg-white p-2" />
          ) : (
            <p className="rounded-2xl bg-surface p-3 font-mono text-xs break-all" data-testid="invoice-qr-text">
              {invoice.qrText}
            </p>
          )}
          <p className="mt-2 text-sm text-muted">Банкны аппаараа QR кодыг уншуулж төлнө үү.</p>
        </div>
      </details>

      {invoice.shortUrl && (
        <p className="text-center">
          <a href={invoice.shortUrl} className="inline-flex min-h-11 items-center font-bold text-brand underline">
            QPay-ээр нээх
          </a>
        </p>
      )}
      <InvoiceActions code={code} purpose={purpose} simulate={canSimulatePayments()} />
    </div>
  );
}
