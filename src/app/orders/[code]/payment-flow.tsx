"use client";

import { type ReactNode, startTransition, useActionState, useEffect, useRef, useState } from "react";
import { FormError } from "@/app/(public)/auth-ui";
import { ActionBar } from "@/components/ui/action-bar";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { formatMnt } from "@/lib/money";
import { type PaymentActionState, checkPaymentAction, openInvoiceAction } from "@/modules/payments/actions";

type Purpose = "deposit" | "balance";

type Props = {
  code: string;
  /** What is due now; null when nothing is. Amounts are the server's. */
  due: { purpose: Purpose; amount: number } | null;
  /** The invoice's contents, when there is an open one. */
  invoice: ReactNode | null;
  /** Payments the server has recorded (late ones excluded). */
  paid: { purpose: Purpose; amount: number }[];
};

export const PURPOSE_LABEL: Record<Purpose, string> = { deposit: "Урьдчилгаа", balance: "Үлдэгдэл" };

const CHECK_EVERY_MS = 5000;

const formFor = (code: string, purpose: Purpose) => {
  const f = new FormData();
  f.set("code", code);
  f.set("purpose", purpose);
  return f;
};

/**
 * Paying: the page's main button, the sheet with the bank apps, and the "paid" screen. The screen appears only when
 * the server's own record shows the payment the customer had the sheet open for, however it got there (their
 * check, QPay's callback, coming back from the bank app).
 */
export function PaymentFlow({ code, due, invoice, paid }: Props) {
  const [open, setOpen] = useState(false);
  const [waitingFor, setWaitingFor] = useState<Purpose | null>(null);
  const [state, ask, asking] = useActionState<PaymentActionState, FormData>(openInvoiceAction, {});
  const lastCheck = useRef(0);

  const done = waitingFor && paid.find((p) => p.purpose === waitingFor);

  const start = () => {
    if (!due) return;
    setWaitingFor(due.purpose);
    setOpen(true);
    if (!invoice) startTransition(() => ask(formFor(code, due.purpose)));
  };

  // Back from the bank app: ask QPay whether the money arrived. Silent: "not yet" is only said when asked.
  const purpose = due?.purpose;
  const canCheck = open && invoice !== null && purpose !== undefined;
  useEffect(() => {
    if (!canCheck) return;
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck.current < CHECK_EVERY_MS) return;
      lastCheck.current = Date.now();
      startTransition(async () => {
        await checkPaymentAction({}, formFor(code, purpose));
      });
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [canCheck, code, purpose]);

  if (done) {
    return (
      <Paid
        purpose={done.purpose}
        amount={done.amount}
        onClose={() => {
          setOpen(false);
          setWaitingFor(null);
        }}
      />
    );
  }
  if (!due) return null;

  const what = PURPOSE_LABEL[due.purpose];
  return (
    <>
      <ActionBar data-testid="main-action">
        <Button onClick={start} aria-haspopup="dialog" className="w-full text-[17px]">
          {what} төлөх · {formatMnt(due.amount)}
        </Button>
      </ActionBar>
      <Sheet open={open} onClose={() => setOpen(false)} label={`${what} төлөх`}>
        <section data-testid="payment-panel">
          <div className="text-center">
            <h2 className="text-muted">{what}</h2>
            <p className="text-[40px] font-extrabold leading-tight" data-testid="invoice-amount">
              {formatMnt(due.amount)}
            </p>
          </div>
          {invoice ??
            (asking ? (
              <p role="status" className="py-8 text-center text-muted">
                QPay нэхэмжлэх бэлдэж байна…
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                <FormError message={state.error} />
                <Button onClick={start} className="w-full">
                  Шинэ нэхэмжлэх авах
                </Button>
              </div>
            ))}
        </section>
      </Sheet>
    </>
  );
}

function Paid({ purpose, amount, onClose }: { purpose: Purpose; amount: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="paid-title"
      data-testid="paid-screen"
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-brand-deep p-0 text-white"
    >
      <div className="mx-auto flex h-full max-w-md flex-col px-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <svg aria-hidden viewBox="0 0 132 132" width="132" height="132">
            <circle cx="66" cy="66" r="66" className="fill-brand" />
            <circle cx="66" cy="66" r="46" fill="#fff" />
            <path d="m46 67 14 14 27-29" fill="none" className="stroke-brand" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h2 id="paid-title" className="mt-3 text-[28px] font-extrabold">
            Төлбөр амжилттай
          </h2>
          <p className="text-[38px] font-extrabold leading-tight">{formatMnt(amount)}</p>
          <p className="text-[17px] leading-relaxed text-tint">
            {purpose === "deposit" ? "Тогооч захиалгыг тань хийж эхэлнэ. Бэлэн болмогц мэдэгдэл ирнэ." : "Захиалга бүрэн төлөгдлөө. Тогооч хүлээлгэж өгөхөд бэлэн."}
          </p>
        </div>
        <Button variant="soft" onClick={() => ref.current?.close()} className="w-full">
          Захиалга руу буцах
        </Button>
      </div>
    </dialog>
  );
}
