import { type Browser, test as base } from "@playwright/test";

const rand = () => Math.floor(Math.random() * 254) + 1;
const randomIp = () => `10.${rand()}.${rand()}.${rand()}`;

/**
 * Every test (and every extra browser context) acts as a different client IP via X-Forwarded-For,
 * which the app reads for rate limits. Otherwise the whole suite shares localhost's per-IP budget
 * and starts tripping limits as it grows.
 */
export const test = base.extend({
  // The fixture callback is named `provide` (not `use`) so the React hooks lint rule leaves it alone.
  context: async ({ context }, provide) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
    await provide(context);
  },
});

/** A second, independent visitor with its own IP. */
export function newClient(browser: Browser) {
  return browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
}

export { expect } from "@playwright/test";
