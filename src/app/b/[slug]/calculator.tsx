"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass, cardClass, inputClass } from "@/components/ui/styles";
import { formatMnt } from "@/lib/money";
import { type PricingConfig, computeQuote } from "@/modules/storefront/quote";

/**
 * Live estimate of a custom cake's base price. Uses the same pure computeQuote as the server;
 * the official price is recomputed on the server when an order is placed (custom-order module).
 */
export function Calculator({
  config,
  slug,
  initial,
  inForm = false,
}: {
  config: PricingConfig;
  slug: string;
  /** Pre-selection, e.g. from the calculator link. Ids the bakery does not offer are ignored. */
  initial?: { sizeId?: string; optionIds?: string[] };
  /** Inside the order form: inputs are named for submission and the order link is hidden. */
  inForm?: boolean;
}) {
  const picked = new Set(initial?.optionIds ?? []);
  const [sizeId, setSizeId] = useState(
    config.sizes.find((s) => s.id === initial?.sizeId)?.id ?? config.sizes[0]?.id ?? "",
  );
  // Single-choice groups: groupId → optionId ("" = none). Multi-choice: a set of option ids.
  const [single, setSingle] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      config.groups.filter((g) => !g.multi).map((g) => [g.id, g.options.find((o) => picked.has(o.id))?.id ?? ""]),
    ),
  );
  const [multi, setMulti] = useState<Set<string>>(
    () => new Set(config.groups.filter((g) => g.multi).flatMap((g) => g.options.filter((o) => picked.has(o.id)).map((o) => o.id))),
  );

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
    <section id="calc" aria-labelledby="calc-title" className={`mt-7 scroll-mt-20 p-4 ${cardClass}`}>
      <h2 id="calc-title" className="text-xl font-extrabold">
        Custom торт — үнийн тооцоолуур
      </h2>

      <fieldset className="mt-3">
        <legend className="mb-2 text-[15px] font-extrabold">Хэмжээ</legend>
        <div className="grid gap-2">
          {config.sizes.map((s) => (
            <label
              key={s.id}
              className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-line px-3.5 py-2 has-checked:border-brand has-checked:bg-field"
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name={inForm ? "sizeId" : "size"}
                  value={s.id}
                  checked={sizeId === s.id}
                  onChange={() => setSizeId(s.id)}
                  className="accent-brand"
                />
                <span>
                  {s.name}
                  {s.servings && <span className="text-sm text-muted"> · {s.servings} хүн</span>}
                </span>
              </span>
              <span className="text-[15px] font-extrabold">{formatMnt(s.basePrice)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {config.groups
        .filter((g) => g.options.length > 0)
        .map((g) => (
          <fieldset key={g.id} className="mt-4">
            <legend className="mb-2 text-[15px] font-extrabold">
              {g.name}
              {g.multi && <span className="font-normal text-muted"> (олныг сонгож болно)</span>}
            </legend>
            {g.multi ? (
              <div className="flex flex-wrap gap-2">
                {g.options.map((o) => (
                  <label
                    key={o.id}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-line px-3.5 py-1.5 text-[15px] has-checked:border-brand has-checked:bg-field"
                  >
                    <input
                      type="checkbox"
                      name={inForm ? "optionIds" : undefined}
                      value={o.id}
                      checked={multi.has(o.id)} onChange={() => toggle(o.id)} className="accent-brand" />
                    {o.name}
                    <span className="text-muted">{formatMnt(o.extraPrice, { sign: true })}</span>
                  </label>
                ))}
              </div>
            ) : (
              <select
                aria-label={g.name}
                name={inForm ? "optionIds" : undefined}
                value={single[g.id] ?? ""}
                onChange={(e) => setSingle((prev) => ({ ...prev, [g.id]: e.target.value }))}
                className={inputClass}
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
        <div className="mt-5 rounded-2xl bg-page p-3.5">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{quote.value.sizeName}</dt>
              <dd>{formatMnt(quote.value.base)}</dd>
            </div>
            {quote.value.lines.map((l) => (
              <div key={`${l.group}-${l.label}`} className="flex justify-between gap-3">
                <dt className="text-muted">
                  {l.group}: {l.label}
                </dt>
                <dd>{formatMnt(l.amount, { sign: true })}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 flex items-baseline justify-between border-t border-line pt-2">
            <span className="font-bold">Суурь үнэ</span>
            <span className="text-2xl font-extrabold text-brand" data-testid="quote-total" aria-live="polite">
              {formatMnt(quote.value.total)}
            </span>
          </p>
          <p className="mt-2 text-sm text-muted">
            Эцсийн үнийг тогооч таны загвар, хүсэлтийг харж санал болгоно.
            {quote.value.minLeadDays > 0 && ` Хамгийн багадаа ${quote.value.minLeadDays} хоногийн өмнө захиална уу.`}
          </p>
        </div>
      )}

      {!inForm && quote.ok && (
        <Link
          href={orderHref(slug, sizeId, optionIds)}
          data-testid="order-link"
          className={buttonClass("primary", "mt-4 w-full")}
        >
          Захиалах
        </Link>
      )}
    </section>
  );
}

/** The order form, pre-filled with this selection. */
export function orderHref(slug: string, sizeId: string, optionIds: string[]) {
  const q = new URLSearchParams({ size: sizeId });
  for (const id of optionIds) q.append("opt", id);
  return `/b/${encodeURIComponent(slug)}/order?${q}`;
}
