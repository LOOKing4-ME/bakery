"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { chipClass } from "@/components/ui/styles";

export type FilterLink = { label: string; href: string; active: boolean };
type Suggestion = { slug: string; name: string; district: string | null };

type Props = {
  bell: ReactNode;
  q: string;
  /** The rest of the current filter, kept when the search changes. */
  keep: [name: string, value: string][];
  quick: FilterLink[];
  events: FilterLink[];
  /** Chosen filters, each a link that removes it. */
  chosen: { label: string; href: string }[];
};

/**
 * The home page's top (SPEC-design-v2.md): search and bell. Focusing the search opens the filters and, as the visitor
 * types, matching bakeries. Scrolling down slides it away; scrolling up a little brings it back. Without JavaScript it
 * stays in place and the filters open with the focus (CSS :focus-within).
 */
export function HomeHeader({ bell, q, keep, quick, events, chosen }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const [text, setText] = useState(q);
  const [found, setFound] = useState<Suggestion[]>([]);
  // Safari does not focus a tapped link, so with JavaScript the panel stays open by state, not only by the focus.
  const [open, setOpen] = useState(false);
  // The header is fixed (so it can come back from anywhere on the page); this keeps its room in the flow.
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const panel = el.querySelector<HTMLElement>("[data-testid=search-panel]");
    // The open panel lies over the list; only the search and the chosen filters take room.
    const measure = () =>
      setHeight(
        el.offsetHeight -
          (panel && panel.offsetParent ? panel.offsetHeight + 10 : 0),
      );
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) =>
      !ref.current?.contains(e.target as Node) && setOpen(false);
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
    if (!t || t === q) {
      setFound([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(t)}`, {
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : []))
        .then(setFound)
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, q]);

  return (
    <>
      <div
        aria-hidden
        style={height === null ? undefined : { height }}
        className={
          height === null ? (chosen.length ? "h-[124px]" : "h-20") : ""
        }
      />
      <header
        ref={ref}
        data-testid="home-header"
        data-hidden={hidden}
        data-open={open}
        className={`group fixed inset-x-0 top-0 z-30 mx-auto max-w-md px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] transition-[transform,background-color] duration-250 motion-reduce:transition-none ${
          hidden ? "-translate-y-full" : ""
        } ${solid ? "bg-page/85 backdrop-blur-md" : ""}`}
      >
        <div className="flex items-center gap-2.5">
          <form
            method="get"
            action="/"
            role="search"
            className="flex h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-full border border-line bg-field pl-4 shadow-card focus-within:border-ink"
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
          {bell}
        </div>

        {chosen.length > 0 && (
          <ul
            className="mt-2.5 flex flex-wrap gap-2"
            aria-label="Сонгосон шүүлтүүр"
          >
            {chosen.map((c) => (
              <li key={c.href + c.label}>
                <Link
                  href={c.href}
                  scroll={false}
                  aria-label={`${c.label} шүүлтүүрийг арилгах`}
                  className="press inline-flex h-[34px] items-center gap-1.5 rounded-full bg-ink px-3 text-[13px] font-bold text-page"
                >
                  {c.label}
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    width="12"
                    height="12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  >
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {/* Opens while the search (or anything in here) has the focus; links keep it open until they are followed. */}
        <div
          className={`mt-2.5 rounded-[1.375rem] bg-surface p-4 shadow-card ${open ? "block" : "hidden group-focus-within:block"}`}
          data-testid="search-panel"
          onClick={(e) => {
            // A chosen filter or bakery: the panel has done its job.
            if ((e.target as HTMLElement).closest("a")) {
              setOpen(false);
              (document.activeElement as HTMLElement | null)?.blur();
            }
          }}
        >
          {found.length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                Санал болгох
              </p>
              <ul className="mt-1">
                {found.map((s) => (
                  <li key={s.slug}>
                    <Link
                      href={`/b/${s.slug}`}
                      className="flex min-h-11 items-center gap-3 text-[15px] font-semibold"
                    >
                      <span className="min-w-0 flex-1 truncate">{s.name}</span>
                      {s.district && (
                        <span className="text-xs text-muted">{s.district}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <nav aria-label="Шүүлтүүр">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">
              Шүүлтүүр
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {quick.map((f) => (
                <Chip key={f.label} f={f} />
              ))}
            </div>
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-muted">
              Арга хэмжээ
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {events.map((f) => (
                <Chip key={f.label} f={f} />
              ))}
            </div>
          </nav>
        </div>
      </header>
    </>
  );
}

function Chip({ f }: { f: FilterLink }) {
  return (
    <Link
      href={f.href}
      scroll={false}
      aria-current={f.active ? "true" : undefined}
      className={chipClass(f.active, "min-h-10 text-sm")}
    >
      {f.label}
    </Link>
  );
}
