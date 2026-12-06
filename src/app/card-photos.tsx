"use client";

import Image from "next/image";
import { type PointerEvent, useEffect, useRef, useState } from "react";

const EVERY_MS = 3000;
const SWIPE_PX = 40;

/**
 * A bakery card's product photos: they cross-fade while the card is on screen, or follow a swipe. Only the photos
 * already shown and the next one are in the page, so the rest are not downloaded for cards nobody looks at.
 */
/** compact: a small square (the home list): no dots, the photos only take turns. */
export function CardPhotos({ urls, compact = false }: { urls: string[]; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const startX = useRef<number | null>(null);
  const swiped = useRef(false);
  const [current, setCurrent] = useState(0);
  const [loaded, setLoaded] = useState(1);
  const [visible, setVisible] = useState(false);
  const [held, setHeld] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || urls.length < 2) return;
    const observer = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.6 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [urls.length]);

  // Seen once: fetch the next photo so the first change does not flash.
  const shownCount = visible ? Math.min(urls.length, Math.max(loaded, current + 2)) : loaded;
  useEffect(() => {
    if (visible) setLoaded((n) => Math.max(n, shownCount));
  }, [visible, shownCount]);

  useEffect(() => {
    if (!visible || held || urls.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => !document.hidden && setCurrent((i) => (i + 1) % urls.length), EVERY_MS);
    return () => clearInterval(timer);
  }, [visible, held, urls.length, current]);

  const down = (e: PointerEvent) => {
    startX.current = e.clientX;
    swiped.current = false;
    setHeld(true);
  };
  const up = (e: PointerEvent) => {
    const dx = startX.current === null ? 0 : e.clientX - startX.current;
    startX.current = null;
    setHeld(false);
    if (urls.length < 2 || Math.abs(dx) < SWIPE_PX) return;
    // Only the click that ends this swipe is swallowed (same task); a later tap opens the bakery as usual.
    swiped.current = true;
    setTimeout(() => (swiped.current = false), 0);
    setCurrent((i) => (i + (dx < 0 ? 1 : urls.length - 1)) % urls.length);
  };

  return (
    <div
      ref={ref}
      data-testid="card-photos"
      data-current={current}
      className="absolute inset-0 touch-pan-y select-none"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={() => {
        startX.current = null;
        setHeld(false);
      }}
      // A swipe inside the card's link must not open the bakery.
      onClickCapture={(e) => {
        if (swiped.current) {
          e.preventDefault();
          e.stopPropagation();
          swiped.current = false;
        }
      }}
    >
      {!ready && <div aria-hidden className="absolute inset-0 bg-field motion-safe:animate-pulse" />}
      {urls.slice(0, Math.max(shownCount, current + 1)).map((url, i) => (
        <Image
          key={url}
          src={url}
          alt=""
          fill
          unoptimized
          draggable={false}
          onLoad={() => setReady(true)}
          className={`object-cover transition-opacity duration-700 motion-reduce:transition-none ${i === current ? "opacity-100" : "opacity-0"}`}
        />
      ))}
      {urls.length > 1 && !compact && (
        <div aria-hidden className="absolute inset-x-0 bottom-5 flex justify-center gap-1.5">
          {urls.map((url, i) => (
            <span key={url} className={`h-[7px] rounded-full transition-[width] ${i === current ? "w-5 bg-brand" : "w-[7px] bg-white"}`} />
          ))}
        </div>
      )}
    </div>
  );
}
