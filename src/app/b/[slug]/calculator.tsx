"use client";

import { useState } from "react";
import { formatMnt } from "@/lib/money";
import { type PricingConfig, computeQuote } from "@/modules/storefront/quote";

/**
 * Live estimate of a custom cake's base price. Uses the same pure computeQuote as the server;
 * the official price is recomputed on the server when an order is placed (custom-order module).
 */
export function Calculator({ config }: { config: PricingConfig }) {
  const [sizeId, setSizeId] = useState(config.sizes[0]?.id ?? "");
  // Single-choice groups: groupId → optionId ("" = none). Multi-choice: a set of option ids.
  const [single, setSingle] = useState<Record<string, string>>({});
  const [multi, setMulti] = useState<Set<string>>(new Set());

  const optionIds = [...Object.values(single).filter(Boolean), ...multi];
  const quote = computeQuote(config, { sizeId, optionIds });

  const toggle = (id: string) =>
    setMulti((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section aria-labelledby="calc-title" className="mt-6 rounded-lg border border-stone-200 bg-white p-4">
      <h2 id="calc-title" className="font-semibold">
        Custom торт — үнийн тооцоолуур
      </h2>

      <fieldset className="mt-3">
        <legend className="mb-2 text-sm font-medium">Хэмжээ</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {config.sizes.map((s) => (
            <label
              key={s.id}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-stone-300 px-3 py-2 has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50"
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name="size"
                  value={s.id}
                  checked={sizeId === s.id}
                  onChange={() => setSizeId(s.id)}
                  className="accent-amber-700"
                />
                <span>
                  {s.name}
                  {s.servings && <span className="text-sm text-stone-500"> · {s.servings} хүн</span>}
                </span>
              </span>
              <span className="text-sm font-medium">{formatMnt(s.basePrice)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {config.groups
        .filter((g) => g.options.length > 0)
        .map((g) => (
          <fieldset key={g.id} className="mt-4">
            <legend className="mb-2 text-sm font-medium">
              {g.name}
              {g.multi && <span className="font-normal text-stone-500"> (олныг сонгож болно)</span>}
            </legend>
            {g.multi ? (
              <div className="flex flex-wrap gap-2">
                {g.options.map((o) => (
                  <label
                    key={o.id}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-stone-300 px-3 py-1.5 text-sm has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50"
                  >
                    <input type="checkbox" checked={multi.has(o.id)} onChange={() => toggle(o.id)} className="accent-amber-700" />
                    {o.name}
                    <span className="text-stone-500">{formatMnt(o.extraPrice, { sign: true })}</span>
                  </label>
                ))}
              </div>
            ) : (
              <select
                aria-label={g.name}
                value={single[g.id] ?? ""}
                onChange={(e) => setSingle((prev) => ({ ...prev, [g.id]: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 sm:w-auto"
              >
                <option value="">Сонгоогүй</option>
                {g.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({formatMnt(o.extraPrice, { sign: true })})
                  </option>
                ))}
              </select>
            )}
          </fieldset>
        ))}

      {quote.ok && (
        <div className="mt-5 rounded-lg bg-stone-50 p-3">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-stone-600">{quote.value.sizeName}</dt>
              <dd>{formatMnt(quote.value.base)}</dd>
            </div>
            {quote.value.lines.map((l) => (
              <div key={`${l.group}-${l.label}`} className="flex justify-between gap-3">
                <dt className="text-stone-600">
                  {l.group}: {l.label}
                </dt>
                <dd>{formatMnt(l.amount, { sign: true })}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 flex items-baseline justify-between border-t border-stone-200 pt-2">
            <span className="font-medium">Суурь үнэ</span>
            <span className="text-xl font-semibold" data-testid="quote-total" aria-live="polite">
              {formatMnt(quote.value.total)}
            </span>
          </p>
          <p className="mt-2 text-xs text-stone-500">
            Эцсийн үнийг боовчин таны загвар, хүсэлтийг харж санал болгоно.
            {quote.value.minLeadDays > 0 && ` Хамгийн багадаа ${quote.value.minLeadDays} хоногийн өмнө захиална уу.`}
          </p>
        </div>
      )}

      <button
        type="button"
        disabled
        className="mt-4 w-full cursor-not-allowed rounded-lg bg-stone-300 px-4 py-2.5 font-medium text-stone-600"
        title="Онлайн захиалга удахгүй нээгдэнэ"
      >
        Захиалах — удахгүй
      </button>
    </section>
  );
}
