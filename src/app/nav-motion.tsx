"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

// The browser shows a still picture of the old page while it waits for the new one, so it waits only this long;
// a slower page simply appears, without the movement.
const WAIT_MS = 250;
const PENDING_AFTER_MS = 200;
const PENDING_MAX_MS = 10_000;

// Parts of a bakery card that travel to the same part of the bakery's page (globals.css names the targets).
const SHARED = ["cover", "logo", "name"] as const;

/**
 * Movement between pages, with the browser's View Transitions: forward and back slide, the bottom navigation's items
 * cross-fade, a bakery card grows into its page. Where the browser has none, pages change as usual. Also a thin line
 * at the top while a slow page is on its way.
 */
export function NavMotion() {
  const pathname = usePathname();
  const arrived = useRef<(() => void) | null>(null);
  // The page before this one in the app, to send a back button there when it lies inside the button's section.
  const pages = useRef<{ now: string | null; before: string | null }>({ now: null, before: null });

  useLayoutEffect(() => {
    if (pages.current.now !== pathname) pages.current = { now: pathname, before: pages.current.now };
    arrived.current?.();
    arrived.current = null;
    delete document.documentElement.dataset.pending;
  }, [pathname]);

  useEffect(() => {
    const root = document.documentElement;
    let pendingTimer: ReturnType<typeof setTimeout> | undefined;

    const onClick = (e: MouseEvent) => {
      // After React: next/link has prevented the default only for navigations it handles itself.
      if (!e.defaultPrevented || e.button !== 0 || !(e.target instanceof Element)) return;
      const link = e.target.closest("a");
      if (!link || link.origin !== location.origin || link.pathname === location.pathname) return;

      clearTimeout(pendingTimer);
      pendingTimer = setTimeout(() => {
        if (link.pathname === location.pathname) return;
        root.dataset.pending = "";
        pendingTimer = setTimeout(() => delete root.dataset.pending, PENDING_MAX_MS);
      }, PENDING_AFTER_MS);

      if (!document.startViewTransition) return;
      const fromCard = link.hasAttribute("data-shares");
      root.dataset.nav = link.closest("[data-nav-tabs]") ? "tab" : link.hasAttribute("data-back") ? "back" : fromCard ? "card" : "forward";
      const shared = fromCard ? SHARED.flatMap((part) => [...link.querySelectorAll<HTMLElement>(`[data-share="${part}"]`)].slice(0, 1).map((el) => ({ el, part }))) : [];
      for (const { el, part } of shared) el.style.viewTransitionName = `shop-${part}`;

      const transition = document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            for (const { el } of shared) el.style.viewTransitionName = "";
            arrived.current = resolve;
            setTimeout(resolve, WAIT_MS);
          }),
      );
      const clear = () => delete root.dataset.nav;
      // Skipped (another one started, the page was hidden) is not an error worth reporting.
      transition.ready.catch(() => {});
      transition.finished.then(clear, clear);
    };

    // A back button goes back where the customer came from when that page is inside the section it points to
    // (the products page, opened from the storefront settings, goes back there, not to the dashboard). Anything else,
    // or a page opened directly, follows the link: history never takes anyone back to a form already sent.
    const onBack = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
      const link = e.target.closest<HTMLAnchorElement>("a[data-back]");
      const before = pages.current.before;
      if (!link || link.origin !== location.origin || !before || before === location.pathname) return;
      // The home page holds every page, so it only counts when it is the page itself.
      if (before !== link.pathname && (link.pathname === "/" || !before.startsWith(`${link.pathname}/`))) return;
      e.preventDefault();
      e.stopPropagation(); // next/link must not navigate as well
      if (!document.startViewTransition) return history.back();
      root.dataset.nav = "back"; // the same slide as any back button
      const transition = document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            arrived.current = resolve;
            history.back();
            setTimeout(resolve, WAIT_MS);
          }),
      );
      const clear = () => delete root.dataset.nav;
      transition.ready.catch(() => {});
      transition.finished.then(clear, clear);
    };

    document.addEventListener("click", onBack, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onBack, true);
      document.removeEventListener("click", onClick);
      clearTimeout(pendingTimer);
    };
  }, []);

  return null;
}
