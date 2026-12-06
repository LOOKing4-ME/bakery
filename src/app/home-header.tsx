"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";

export type Shortcut = { label: string; hint: string; href: string };
type Suggestion = { slug: string; name: string; district: string | null };

type Props = {
  bell: ReactNode;
  q: string;
  /** The rest of the current filter, kept when the search changes. */
  keep: [name: string, value: string][];
  /** "Түргэн хайлт": shown while nothing is typed. */
  shortcuts: Shortcut[];
  /** Chosen filters, each a link that removes it. */
  chosen: { label: string; href: string }[];
};

/**
 * The home page's top (SPEC-design-v2.md): search and bell. Focusing the search opens the filters and, as the visitor
 * types, matching bakeries. Scrolling down slides it away; scrolling up a little brings it back. Without JavaScript it
 * stays in place and the filters open with the focus (CSS :focus-within).
 */
export function HomeHeader({ bell, q, keep, shortcuts, chosen }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const [text, setText] = useState(q);
  // Kept with the text they answer, so an older answer never shows for newer typing.
  const [answer, setAnswer] = useState<{ for: string; items: Suggestion[] }>({ for: "", items: [] });
  // Safari does not focus a tapped link, so with JavaScript the panel stays open by state, not only by the focus.
  const [open, setOpen] = useState(false);
  const typing = text.trim() !== "" && text.trim() !== q;
  const found = answer.for === text.trim() ? answer.items : [];
  // The header is fixed (so it can come back from anywhere on the page); this keeps its room in the flow.
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const panel = el.querySelector<HTMLElement>("[data-testid=search-panel]");
    // The open panel lies over the list; only the search and the chosen filters take room.
    const measure = () => setHeight(el.offsetHeight - (panel && panel.offsetParent ? panel.offsetHeight + 10 : 0));
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      (document.activeElement as HTMLElement | null)?.blur();
    };
    addEventListener("pointerdown", outside);
    addEventListener("keydown", esc);
    return () => {
      removeEventListener("pointerdown", outside);
      removeEventListener("keydown", esc);
    };
  }, [open]);

  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        const dy = y - last;
        last = y;
        setSolid(y > 8);
        if (y < 40 || dy < -4) setHidden(false);
        else if (dy > 4) {
          setHidden(true);
          setOpen(false);
        }
      });
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const t = text.trim();
    if (!t || t === q) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(t)}`, {
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : []))
        .then((items: Suggestion[]) => setAnswer({ for: t, items }))
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, q]);

  return (
    <>
      <div aria-hidden style={height === null ? undefined : { height }} className={height === null ? (chosen.length ? "h-[124px]" : "h-20") : ""} />
      <header
        ref={ref}
        data-testid="home-header"
        data-hidden={hidden}
        data-open={open}
        className={`group fixed inset-x-0 top-0 z-30 mx-auto max-w-md px-5 pb-3.5 pt-[max(1rem,env(safe-area-inset-top))] transition-[transform,background-color] duration-250 motion-reduce:transition-none ${
          hidden ? "-translate-y-full" : ""
        } ${solid ? "bg-page/85 backdrop-blur-md" : ""}`}
      >
        <div className="flex items-center gap-2.5">
          <form
            method="get"
            action="/"
            role="search"
            className="flex h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-full border border-line bg-field pl-4 shadow-[0_6px_18px_rgb(60_20_35/0.10)] focus-within:border-ink"
          >
            {keep.map(([name, value], i) => (
              <input key={i} type="hidden" name={name} value={value} />
            ))}
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="shrink-0 text-muted"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              type="search"
              name="q"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => setOpen(true)}
              maxLength={80}
              autoComplete="off"
              aria-label="Бэйкери хайх"
              placeholder="Бэйкери, торт хайх"
              className="h-full min-w-0 flex-1 rounded-full bg-transparent pr-4 text-base outline-none"
            />
          </form>
          {/* A tap must not move the focus here: that would open the search panel on the way to the notifications. */}
          <span className="contents" onMouseDown={(e) => e.preventDefault()}>
            {bell}
          </span>
        </div>

        {chosen.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Сонгосон шүүлтүүр">
            {chosen.map((c) => (
              <li key={c.href + c.label}>
                <Link
                  href={c.href}
                  scroll={false}
                  aria-label={`${c.label} шүүлтүүрийг арилгах`}
                  className="press inline-flex h-[34px] items-center gap-1.5 rounded-full bg-ink px-3 text-[13px] font-bold text-page"
                >
                  {c.label}
                  <svg aria-hidden viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {/* Opens while the search box (or a link in it) has the focus. The bell does not take the focus on a tap, so it never opens it. */}
        <div
          className={`mt-2.5 rounded-[1.375rem] bg-surface px-4 pb-1.5 pt-3.5 shadow-[0_16px_40px_rgb(40_15_25/0.20)] ${open ? "block" : "hidden group-focus-within:block"}`}
          data-testid="search-panel"
          onClick={(e) => {
            // A chosen filter or bakery: the panel has done its job.
            if ((e.target as HTMLElement).closest("a")) {
              setOpen(false);
              (document.activeElement as HTMLElement | null)?.blur();
            }
          }}
        >
          {/* As on the canvas: quick filters until something is typed, then matching bakeries. */}
          <p className="text-xs font-bold uppercase tracking-wider text-muted">{typing ? "Санал болгох" : "Түргэн хайлт"}</p>
          <nav aria-label={typing ? "Санал болгох бэйкери" : "Шүүлтүүр"}>
            {/* Shortcuts stay on this page (keep the place); a bakery is a new page and opens at its top. */}
            <ul className="flex flex-col">
              {(typing ? found.map((s) => ({ label: s.name, hint: s.district ?? "", href: `/b/${s.slug}` })) : shortcuts).map((s) => (
                <li key={`${s.label} ${s.href}`}>
                  <Link href={s.href} scroll={typing ? undefined : false} className="flex h-11 items-center gap-3 text-[15px] font-semibold text-ink">
                    <svg
                      aria-hidden
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      className="shrink-0 text-muted"
                    >
                      <circle cx="11" cy="11" r="7" />
                      <path d="M20 20l-3.5-3.5" />
                    </svg>
                    <span className="min-w-0 flex-1 truncate">{s.label}</span>
                    {s.hint && <span className="text-xs font-semibold text-muted">{s.hint}</span>}
                  </Link>
                </li>
              ))}
            </ul>
            {typing && found.length === 0 && <p className="py-2 text-sm text-muted">Enter дарж бүх үр дүнг харна уу.</p>}
          </nav>
        </div>
      </header>
    </>
  );
}
