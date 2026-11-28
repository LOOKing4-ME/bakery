"use client";

import Link from "next/link";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { offsetOf } from "./carousel-math";

export type FeaturedCard = { slug: string; name: string; place: string; badge: string; tags: string[]; image: string | null };

const STEP_PX = 150; // how far a neighbour sits, and how far a drag moves one card
const DRAG_PX = 8;

/**
 * "Санал болгож буй" (SPEC-design-v2.md): big cards turning like a carousel. The middle card opens its bakery; a side
 * card or a dot brings that card to the middle; a finger drags them round; arrow keys work too. Until the script runs it
 * is a plain row that scrolls sideways, every card a link. With less motion the cards change places without gliding.
 */
export function FeaturedCarousel({ cards, title, titleId }: { cards: FeaturedCard[]; title: string; titleId: string }) {
  const n = cards.length;
  const [turning, setTurning] = useState(false);
  const [still, setStill] = useState(false);
  const [at, setAt] = useState(0);
  const [dx, setDx] = useState(0);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);

  useEffect(() => {
    // Always the 3D carousel once the script runs (as on the canvas); with less motion the cards change places at once.
    setTurning(n > 1);
    const less = matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setStill(less.matches);
    apply();
    less.addEventListener("change", apply);
    return () => less.removeEventListener("change", apply);
  }, [n]);

  const go = (i: number) => setAt(((i % n) + n) % n);

  const heading = (
    <div className="flex items-baseline justify-between">
      <h2 id={titleId} className="text-[22px] font-extrabold tracking-tight">
        {title}
      </h2>
      <span className="text-[13px] font-semibold text-muted" aria-hidden>
        {turning ? `${at + 1} / ${n}` : n}
      </span>
    </div>
  );

  if (!turning) {
    return (
      <div className="flex flex-col gap-3.5">
        {heading}
        <ul className="-mx-6 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-6 pb-2 [scrollbar-width:none]" data-testid="featured-row">
          {cards.map((c) => (
            <li key={c.slug} className="w-[252px] shrink-0 snap-center">
              <Link href={`/b/${c.slug}`} className="press block" data-testid="featured-card">
                <Card card={c} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const down = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { x: e.clientX, moved: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const by = e.clientX - d.x;
    if (!d.moved && Math.abs(by) > DRAG_PX) {
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (d.moved) setDx(by);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    let steps = Math.round(-dx / STEP_PX);
    if (steps === 0 && Math.abs(dx) > 40) steps = dx < 0 ? 1 : -1;
    go(at + Math.max(-2, Math.min(2, steps)));
    setDx(0);
    // Only the click that ends this very drag is swallowed (it comes in the same task); a later tap is a tap.
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 0);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") go(at + 1);
    else if (e.key === "ArrowLeft") go(at - 1);
    else return;
    e.preventDefault();
  };

  return (
    // The side cards reach past the screen's edges: clipped sideways, so the page never scrolls sideways.
    <div onKeyDown={keys} className="-mx-6 flex flex-col gap-3.5 overflow-x-clip px-6">
      {heading}

      <div
        className="relative h-[344px] touch-pan-y select-none [perspective:1000px]"
        data-testid="featured-carousel"
        data-current={at}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        // A link or photo dragged by the browser would cancel the pointer and stop the turn.
        onDragStart={(e) => e.preventDefault()}
        // A drag must not open the card it ends on.
        onClickCapture={(e) => {
          if (justDragged.current) {
            e.preventDefault();
            e.stopPropagation();
            justDragged.current = false;
          }
        }}
      >
        <div className="absolute inset-0 [transform-style:preserve-3d]">
          {cards.map((c, i) => {
            const d = offsetOf(i, at + -dx / STEP_PX, n);
            const ad = Math.abs(d);
            const middle = ad < 0.5;
            return (
              <div
                key={c.slug}
                aria-hidden={ad > 1.5 ? true : undefined}
                className={`absolute left-1/2 top-1 -ml-[126px] h-[332px] w-[252px] ${dx || still ? "" : "transition-[transform,opacity] duration-[550ms] ease-[cubic-bezier(.2,.8,.2,1)]"}`}
                style={{
                  transform: `translateX(${(d * STEP_PX).toFixed(1)}px) translateZ(${(-ad * 140).toFixed(1)}px) rotateY(${(-d * 40).toFixed(1)}deg)`,
                  opacity: ad > 1.7 ? 0 : 1 - ad * 0.28,
                  zIndex: 100 - Math.round(ad * 10),
                  pointerEvents: ad > 1.5 ? "none" : "auto",
                }}
              >
                {middle ? (
                  <Link href={`/b/${c.slug}`} draggable={false} className="block size-full" data-testid="featured-card" aria-label={`${c.name} нээх`}>
                    <Card card={c} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => go(i)}
                    tabIndex={ad > 1.5 ? -1 : 0}
                    aria-label={`${c.name}-г голд гаргах`}
                    className="block size-full text-left"
                    data-testid="featured-card"
                  >
                    <Card card={c} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex justify-center gap-1.5">
        {cards.map((c, i) => (
          <button
            key={c.slug}
            type="button"
            onClick={() => go(i)}
            aria-label={`${i + 1}-р санал: ${c.name}`}
            aria-current={i === at ? "true" : undefined}
            className="flex size-7 items-center justify-center"
          >
            <span className={`h-1.5 rounded-full transition-[width] duration-300 ${i === at ? "w-[18px] bg-brand" : "w-1.5 bg-line"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

function Card({ card: c }: { card: FeaturedCard }) {
  return (
    <span className="flex h-[332px] flex-col overflow-hidden rounded-[1.75rem] bg-surface shadow-[0_18px_40px_rgb(60_20_35/0.24)]">
      <span className="relative h-[196px] shrink-0 bg-tint">
        {c.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- a public product photo, one per card
          <img src={c.image} alt="" draggable={false} className="size-full object-cover" />
        ) : (
          <span aria-hidden className="flex size-full items-center justify-center text-6xl font-extrabold text-brand">
            {c.name.slice(0, 1)}
          </span>
        )}
        <span className="absolute right-3.5 top-3.5 rounded-full bg-surface/95 px-2.5 py-1 text-[13px] font-extrabold text-ink">{c.badge}</span>
      </span>
      <span className="flex flex-col gap-1.5 px-[18px] py-4">
        <span className="truncate text-xl font-extrabold">{c.name}</span>
        {c.place && <span className="text-[13px] text-muted">{c.place}</span>}
        <span className="mt-1 flex flex-wrap gap-1.5">
          {c.tags.map((t) => (
            <span key={t} className="rounded-xl bg-tint px-2.5 py-1 text-xs font-bold text-ink">
              {t}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
