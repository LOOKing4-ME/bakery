"use client";

import { useState } from "react";
import { formatMnt } from "@/lib/money";
import { inputClass } from "@/components/ui/styles";
import { EVENT_TYPES } from "@/modules/storefront/labels";

// Form sections shared by the custom-cake request and the ready-made product order.

export type Pickup = { address: string | null } | null;
export type Delivery = { fee: number; districts: { code: string; label: string }[] } | null;
type Values = { eventDate: string; eventType: string; fulfillment: string; district: string; address: string };

/** Event day (between `earliest` and `latest`) and an optional event type. */
export function EventSection({ earliest, latest, values }: { earliest: string; latest: string; values: Values }) {
  return (
    <section className="space-y-3 rounded-3xl bg-surface shadow-card p-4">
      <h2 className="text-lg font-extrabold">Арга хэмжээ</h2>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Огноо</span>
        <input name="eventDate" type="date" required min={earliest} max={latest} defaultValue={values.eventDate} className={inputClass} />
        <span className="mt-1 block text-sm text-muted" data-testid="earliest-date">
          Хамгийн эрт: {earliest}
        </span>
      </label>
      <label className="block text-[15px]">
        <span className="mb-1.5 block font-extrabold">Төрөл (заавал биш)</span>
        <select name="eventType" defaultValue={values.eventType} className={inputClass}>
          <option value="">Сонгоогүй</option>
          {Object.entries(EVENT_TYPES).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

/** Pickup or delivery; delivery asks for a served district and an address. */
export function HandoverSection({ pickup, delivery, values }: { pickup: Pickup; delivery: Delivery; values: Values }) {
  const [method, setMethod] = useState(values.fulfillment);
  return (
    <section className="space-y-3 rounded-3xl bg-surface shadow-card p-4">
      <h2 className="text-lg font-extrabold">Хүлээн авах</h2>
      <div className="grid gap-2">
        {pickup && (
          <label className="flex min-h-12 cursor-pointer items-start gap-2.5 rounded-2xl border-2 border-line p-3.5 text-[15px] has-checked:border-brand has-checked:bg-field">
            <input
              type="radio"
              name="fulfillment"
              value="pickup"
              checked={method === "pickup"}
              onChange={() => setMethod("pickup")}
              className="mt-1 accent-brand"
            />
            <span>
              <span className="block font-bold">Очиж авах</span>
              {pickup.address && <span className="text-muted">{pickup.address}</span>}
            </span>
          </label>
        )}
        {delivery && (
          <label className="flex min-h-12 cursor-pointer items-start gap-2.5 rounded-2xl border-2 border-line p-3.5 text-[15px] has-checked:border-brand has-checked:bg-field">
            <input
              type="radio"
              name="fulfillment"
              value="delivery"
              checked={method === "delivery"}
              onChange={() => setMethod("delivery")}
              className="mt-1 accent-brand"
            />
            <span>
              <span className="block font-bold">Хүргүүлэх</span>
              <span className="text-muted">{delivery.fee > 0 ? formatMnt(delivery.fee) : "Үнэгүй"}</span>
            </span>
          </label>
        )}
      </div>
      {delivery && method === "delivery" && (
        <>
          <label className="block text-[15px]">
            <span className="mb-1.5 block font-extrabold">Дүүрэг</span>
            <select name="district" required defaultValue={values.district} className={inputClass}>
              <option value="">Сонгоно уу</option>
              {delivery.districts.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[15px]">
            <span className="mb-1.5 block font-extrabold">Хаяг</span>
            <input name="address" required maxLength={300} defaultValue={values.address} className={inputClass} />
          </label>
        </>
      )}
    </section>
  );
}
