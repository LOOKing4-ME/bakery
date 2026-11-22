import type { Metadata } from "next";
import Link from "next/link";
import { formatMnt } from "@/lib/money";
import { listCustomerOrders } from "@/modules/custom-order";
import { requireUser } from "@/modules/identity";
import { StatusBadge, UnreadBadge } from "./status-badge";

export const metadata: Metadata = { title: "Миний захиалга" };

const ymd = (d: Date) => d.toISOString().slice(0, 10);

export default async function MyOrders() {
  const user = await requireUser();
  const orders = await listCustomerOrders(user.id);

  return (
    <>
      <h1 className="text-2xl font-semibold">Миний захиалга</h1>
      {orders.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-stone-300 p-6 text-center text-stone-600" data-testid="no-orders">
          Захиалга алга байна.{" "}
          <Link href="/" className="font-medium text-amber-800 underline">
            Бэйкери хайх
          </Link>
        </p>
      ) : (
        <ul className="mt-6 space-y-3" data-testid="order-list">
          {orders.map((o) => (
            <li key={o.code}>
              <Link
                href={`/orders/${o.code}`}
                className="block rounded-lg border border-stone-200 bg-white p-4 hover:border-amber-600"
                data-testid="order-row"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold">{o.code}</span>
                  <span className="flex flex-wrap gap-2">
                    <UnreadBadge count={o.unread} />
                    <StatusBadge status={o.status} kind={o.kind} />
                  </span>
                </div>
                <div className="mt-1 font-medium">{o.bakeryName}</div>
                <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm text-stone-600">
                  <span>
                    {o.kind === "custom" ? "Custom торт" : "Бэлэн бүтээгдэхүүн"} · {ymd(o.eventDate)}
                  </span>
                  <span>{formatMnt(o.total)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
