import type { Dispute } from "@prisma/client";
import { formatMnt } from "@/lib/money";

const LABEL: Record<Dispute["status"], string> = {
  open: "Асуудал мэдэгдсэн — админ шалгаж байна",
  refunded: "Шийдсэн — бүтэн буцаалт",
  partially_refunded: "Шийдсэн — хэсэгчилсэн буцаалт",
  rejected: "Шийдсэн — буцаалтгүй",
};

/** The dispute on an order, as both sides see it. */
export function DisputeStatus({ dispute, audience }: { dispute: Dispute; audience: "customer" | "baker" }) {
  return (
    <section className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm" data-testid="dispute-status">
      <h2 className="font-semibold text-red-900">{LABEL[dispute.status]}</h2>
      <p className="mt-1 whitespace-pre-line break-words text-stone-800">
        <span className="text-stone-500">{audience === "customer" ? "Таны бичсэн: " : "Захиалагчийн бичсэн: "}</span>
        {dispute.reason}
      </p>
      {dispute.status === "open" && audience === "baker" && (
        <p className="mt-2 text-xs text-stone-600">Шийдвэр гартал энэ захиалгын мөнгө танд шилжихгүй.</p>
      )}
      {dispute.resolution && (
        <p className="mt-2 text-stone-800">
          <span className="text-stone-500">Админы шийдвэр: </span>
          {dispute.resolution}
          {dispute.refundAmount ? ` (${formatMnt(dispute.refundAmount)})` : ""}
        </p>
      )}
    </section>
  );
}
