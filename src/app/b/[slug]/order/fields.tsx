"use client";

import { useState } from "react";
import { formatMnt } from "@/lib/money";
import { EVENT_TYPES } from "@/modules/storefront/labels";

// Form sections shared by the custom-cake request and the ready-made product order.

export const input =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200";

export type Pickup = { address: string | null } | null;
export type Delivery = { fee: number; districts: { code: string; label: string }[] } | null;
type Values = { eventDate: string; eventType: string; fulfillment: string; district: string; address: string };

/** Event day (between `earliest` and `latest`) and an optional event type. */
export function EventSection({ earliest, latest, values }: { earliest: string; latest: string; values: Values }) {
  return (
    <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="font-semibold">Арга хэмжээ</h2>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Огноо</span>
        <input name="eventDate" type="date" required min={earliest} max={latest} defaultValue={values.eventDate} className={input} />
        <span className="mt-1 block text-xs text-stone-500" data-testid="earliest-date">
          Хамгийн эрт: {earliest}
        </span>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Төрөл (заавал биш)</span>
        <select name="eventType" defaultValue={values.eventType} className={input}>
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
    <section className="space-y-3 rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="font-semibold">Хүлээн авах</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {pickup && (
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-stone-300 p-3 text-sm has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50">
            <input
              type="radio"
              name="fulfillment"
              value="pickup"
              checked={method === "pickup"}
              onChange={() => setMethod("pickup")}
              className="mt-0.5 accent-amber-700"
            />
            <span>
              <span className="block font-medium">Очиж авах</span>
              {pickup.address && <span className="text-stone-600">{pickup.address}</span>}
            </span>
          </label>
        )}
        {delivery && (
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-stone-300 p-3 text-sm has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50">
            <input
              type="radio"
              name="fulfillment"
              value="delivery"
              checked={method === "delivery"}
              onChange={() => setMethod("delivery")}
              className="mt-0.5 accent-amber-700"
            />
            <span>
              <span className="block font-medium">Хүргүүлэх</span>
              <span className="text-stone-600">{delivery.fee > 0 ? formatMnt(delivery.fee) : "Үнэгүй"}</span>
            </span>
          </label>
        )}
      </div>
      {delivery && method === "delivery" && (
        <>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Дүүрэг</span>
            <select name="district" required defaultValue={values.district} className={input}>
              <option value="">Сонгоно уу</option>
              {delivery.districts.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Хаяг</span>
            <input name="address" required maxLength={300} defaultValue={values.address} className={input} />
          </label>
        </>
      )}
    </section>
  );
}
