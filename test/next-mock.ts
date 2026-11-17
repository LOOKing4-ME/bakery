/**
 * In-memory stand-ins for next/headers and next/navigation, so server actions and guards can run
 * under Vitest. Use from a test file:
 *
 *   vi.mock("server-only", () => ({}));
 *   vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
 *   vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
 */

type CookieOptions = { expires?: Date; httpOnly?: boolean; secure?: boolean; sameSite?: string; path?: string };

export const cookieJar = new Map<string, { value: string; options: CookieOptions }>();
export const requestHeaders = new Headers();

export class RedirectSignal extends Error {
  constructor(public readonly url: string) {
    super(`redirect:${url}`);
  }
}
export class ForbiddenSignal extends Error {
  constructor() {
    super("forbidden");
  }
}

export function resetNext(headers: Record<string, string> = {}) {
  cookieJar.clear();
  for (const key of [...requestHeaders.keys()]) requestHeaders.delete(key);
  for (const [k, v] of Object.entries(headers)) requestHeaders.set(k, v);
}

const cookieStore = {
  get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name)!.value } : undefined),
  set: (name: string, value: string, options: CookieOptions = {}) => {
    cookieJar.set(name, { value, options });
  },
  delete: (name: string) => {
    cookieJar.delete(name);
  },
};

export const headersModule = {
  cookies: async () => cookieStore,
  headers: async () => requestHeaders,
};

export const navigationModule = {
  redirect: (url: string): never => {
    throw new RedirectSignal(url);
  },
  forbidden: (): never => {
    throw new ForbiddenSignal();
  },
};

/** Runs `fn` and returns the URL it redirected to (fails if it did not redirect). */
export async function redirectOf(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof RedirectSignal) return e.url;
    throw e;
  }
  throw new Error("expected a redirect");
}

export function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}
