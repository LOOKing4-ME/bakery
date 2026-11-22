import Link from "next/link";
import { notFound } from "next/navigation";
import { formatMnt } from "@/lib/money";
import { ubMonthDayTime } from "@/lib/ub-time";
import { requireRole } from "@/modules/identity";
import { disputeDetail } from "@/modules/platform-admin";
import { DisputeStatus } from "@/app/orders/dispute-status";
import { ResolveDisputeForm } from "../../admin-forms-pa";

export const metadata = { title: "Маргаан" };

type Props = { params: Promise<{ id: string }> };

// Opening this page reads a private chat, so it is logged as view_order_chat (SPEC-platform-admin.md).
export default async function AdminDisputePage({ params }: Props) {
  const user = await requireRole("admin");
  const admin = { id: user.id, label: [user.name, user.email ?? user.phone].filter(Boolean).join(" · ") };
  const detail = await disputeDetail(admin, (await params).id);
  if (!detail) notFound();
  const { dispute, order, messages } = detail;

  return (
    <main className="space-y-6">
      <Link href="/admin/disputes" className="text-sm text-stone-500 hover:text-stone-800">
        ← Маргаан
      </Link>
      <div>
        <h1 className="font-mono text-2xl font-semibold">{order.code}</h1>
        <p className="text-sm text-stone-600">
          {order.bakery} · захиалагч {order.customerName} · хүлээлгэж өгсөн {order.handedOverAt ? ubMonthDayTime(order.handedOverAt) : "—"}
        </p>
        <p className="text-sm text-stone-600">
          Нийт {order.total !== null ? formatMnt(order.total) : "—"} · төлсөн <span data-testid="paid">{formatMnt(order.paid)}</span>
        </p>
      </div>
      <DisputeStatus dispute={dispute} audience="baker" />
      {dispute.imageKeys.length > 0 && (
        <div className="flex flex-wrap gap-2" data-testid="dispute-photos">
          {dispute.imageKeys.map((k) => (
            // eslint-disable-next-line @next/next/no-img-element -- private photo served by /orders/media with no-store
            <img key={k} src={`/orders/media/${k}`} alt="Маргааны зураг" className="h-32 w-32 rounded object-cover" />
          ))}
        </div>
      )}
      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Чат</h2>
        {messages.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600">Мессеж алга.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm" data-testid="admin-chat">
            {messages.map((m, i) => (
              <li key={i}>
                <span className="text-xs text-stone-500">
                  {m.from === "customer" ? "Захиалагч" : "Тогооч"} · {ubMonthDayTime(m.createdAt)}
                </span>
                <p className="whitespace-pre-line break-words">{m.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      {dispute.status === "open" && (
        <section className="rounded-lg border border-amber-300 bg-amber-50 p-4">
          <h2 className="mb-3 font-semibold">Шийдвэр</h2>
          <ResolveDisputeForm disputeId={dispute.id} paid={order.paid} />
        </section>
      )}
    </main>
  );
}
