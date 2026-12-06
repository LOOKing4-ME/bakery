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
    <section className="mt-6 rounded-3xl bg-danger-soft p-4 text-[15px]" data-testid="dispute-status">
      <h2 className="font-extrabold text-danger">{LABEL[dispute.status]}</h2>
      <p className="mt-1 whitespace-pre-line break-words text-ink">
        <span className="text-muted">{audience === "customer" ? "Таны бичсэн: " : "Захиалагчийн бичсэн: "}</span>
        {dispute.reason}
      </p>
      {dispute.status === "open" && audience === "baker" && (
        <p className="mt-2 text-xs text-muted">Шийдвэр гартал энэ захиалгын мөнгө танд шилжихгүй.</p>
      )}
      {dispute.resolution && (
        <p className="mt-2 text-ink">
          <span className="text-muted">Админы шийдвэр: </span>
          {dispute.resolution}
          {dispute.refundAmount ? ` (${formatMnt(dispute.refundAmount)})` : ""}
        </p>
      )}
    </section>
  );
}
