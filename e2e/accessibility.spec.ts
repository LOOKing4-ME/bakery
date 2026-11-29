import { seedCustomOrder, seedExamplePricing, seedProducts, sql } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import type { Page } from "@playwright/test";

// Site design, Success Criteria 4 (and SPEC-design-v2.md, both modes): what a screen reader and a thumb need, on every page outside the admin.
async function problems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const shown = (el: Element) => el.checkVisibility({ checkVisibilityCSS: true });
    const say = (what: string, el: Element) => out.push(`${what}: ${el.outerHTML.slice(0, 110)}`);
    const textOf = (el: Element) => (el.textContent ?? "").trim();
    const named = (el: Element) =>
      Boolean(
        el.getAttribute("aria-label")?.trim() ||
          (el.getAttribute("aria-labelledby") ?? "").split(" ").some((id) => id && textOf(document.getElementById(id) ?? document.createElement("i"))) ||
          textOf(el) ||
          [...el.querySelectorAll("img[alt]")].some((i) => i.getAttribute("alt")),
      );

    if (document.documentElement.lang !== "mn") out.push("lang is not mn");
    if (document.querySelectorAll("h1").length !== 1) out.push(`${document.querySelectorAll("h1").length} h1`);
    if (document.querySelectorAll("main").length > 1) out.push("more than one main");
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) out.push(`duplicate id ${id}`);
    for (const el of document.querySelectorAll("img:not([alt])")) say("image without alt", el);
    for (const el of document.querySelectorAll("a[href], button, summary")) if (shown(el) && !named(el)) say("no name", el);
    for (const el of document.querySelectorAll<HTMLInputElement>("input:not([type=hidden]), select, textarea")) {
      if (shown(el) && !el.labels?.length && !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby")) say("no label", el);
    }
    // Thumb size: buttons, and links that are not part of a sentence.
    for (const el of document.querySelectorAll<HTMLElement>("button, summary, a[href]")) {
      if (!shown(el) || el.closest("nextjs-portal") || (el.tagName === "A" && getComputedStyle(el).display === "inline")) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 36 || r.width < 36) say(`small ${Math.round(r.width)}x${Math.round(r.height)}`, el);
    }
    return out;
  });
}

test("every page outside the admin has names, labels, one heading and targets a thumb can hit", async ({ page, browser }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await registerUser(page);
  const slug = await openBakery(page, "Хүртээмж Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedExamplePricing(slug);
  seedProducts(slug);

  const client = await newClient(browser);
  const tab = await client.newPage();
  await tab.setViewportSize({ width: 375, height: 812 });
  const customer = await registerUser(tab, { name: "Сараа" });
  const open = seedCustomOrder(slug, customer.e164, "AXSA-2345");
  const given = seedCustomOrder(slug, customer.e164, "AXSB-2345");
  sql(`UPDATE "Order" SET "status" = 'handed_over', "handedOverAt" = now(), "closedAt" = now() WHERE "code" = '${given}'`);
  const visitor = await newClient(browser);
  const guest = await visitor.newPage();
  await guest.setViewportSize({ width: 375, height: 812 });

  await guest.goto(`/b/${slug}`);
  const product = (await guest.getByTestId("product-card").first().getByRole("link").getAttribute("href"))!;

  const pages: [Page, string[]][] = [
    [guest, ["/", "/login", "/register", "/forgot", `/b/${slug}`, `/b/${slug}/cake`, product, "/no-such-page"]],
    [tab, ["/chats", "/orders", "/orders?tab=done", `/orders/${open}`, `/orders/${given}`, "/notifications", "/profile", `/b/${slug}/cake?step=6`, `/b/${slug}/cake?step=7`, `/b/${slug}/order/products`, "/dashboard/bakery/new"]],
    [
      page,
      [
        "/dashboard",
        "/dashboard/orders",
        `/dashboard/orders/${open}`,
        "/dashboard/payouts",
        "/dashboard/reviews",
        "/dashboard/bakery/profile",
        "/dashboard/storefront",
        "/dashboard/storefront/cake",
        "/dashboard/storefront/products",
        "/dashboard/storefront/portfolio",
        "/dashboard/storefront/fulfillment",
      ],
    ],
  ];
  // The check itself must be able to fail.
  await guest.goto("/login");
  await guest.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<h1>x</h1><img src="/x.png"><button style="display:block;width:20px;height:20px"></button><input id="q"><i id="q"></i>'));
  const planted = (await problems(guest)).join(" | ");
  for (const what of ["2 h1", "image without alt", "no name", "small 20x20", "no label", "duplicate id q"]) expect(planted).toContain(what);

  // SPEC-design-v2.md: the same in both modes (dark taken from the device here; the colours are checked in tokens.test.ts).
  const found: Record<string, string[]> = {};
  for (const scheme of ["light", "dark"] as const) {
    for (const [p, paths] of pages) {
      await p.emulateMedia({ colorScheme: scheme });
      for (const path of paths) {
        await p.goto(path);
        await expect(p.locator("h1")).toBeVisible();
        expect(await p.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe(scheme);
        const list = await problems(p);
        if (list.length) found[`${scheme} ${path}`] = list;
      }
    }
  }
  expect(found).toEqual({});
  await client.close();
  await visitor.close();
});
