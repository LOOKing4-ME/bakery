"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * Fades its content away as the page scrolls past it. Without JavaScript it simply scrolls off. Something the visitor
 * opened inside it (<details>) stays readable.
 */
export function FadeOnScroll({ children, "data-testid": testId }: { children: ReactNode; "data-testid"?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const open = el.querySelector("details[open]") !== null;
      const gone = open ? 0 : Math.min(1, Math.max(0, window.scrollY / (el.offsetHeight * 0.85)));
      el.style.opacity = String(1 - gone);
      if (!still) el.style.transform = gone ? `translateY(${gone * 30}px) scale(${1 - gone * 0.04})` : "";
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(paint);
    };
    paint();
    addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("toggle", onScroll, true);
    return () => {
      removeEventListener("scroll", onScroll);
      el.removeEventListener("toggle", onScroll, true);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={ref} className="origin-bottom" data-testid={testId}>
      {children}
    </div>
  );
}
