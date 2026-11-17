import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { ForbiddenSignal, cookieJar, redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);

const { requireBakeryOwner, requireRole, requireUser } = await import("./guards");
const { getCurrentUser } = await import("./current-user");
const { createSession } = await import("./session");
const { readSessionToken, setSessionCookie, deleteSessionCookie, SESSION_COOKIE } = await import("./session-cookie");
const { clientIp } = await import("./request");
const { openBakery } = await import("./bakery");

async function signIn(opts: { isAdmin?: boolean } = {}) {
  const { user } = await createUser();
  if (opts.isAdmin) await db.user.update({ where: { id: user.id }, data: { isAdmin: true } });
  const { token, expiresAt } = await createSession(user.id);
  await setSessionCookie(token, expiresAt);
  return user;
}

describe("guards", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/dashboard/bakery/profile" });
  });

  it("send anonymous visitors to login with a way back", async () => {
    expect(await redirectOf(() => requireUser())).toBe("/login?next=%2Fdashboard%2Fbakery%2Fprofile");
    expect(await redirectOf(() => requireRole("admin"))).toBe("/login?next=%2Fdashboard%2Fbakery%2Fprofile");
    expect(await redirectOf(() => requireBakeryOwner("b1"))).toBe("/login?next=%2Fdashboard%2Fbakery%2Fprofile");
  });

  it("drop an unsafe way back", async () => {
    resetNext({ "x-pathname": "//evil.example" });
    expect(await redirectOf(() => requireUser())).toBe("/login");
  });

  it("return the signed-in user", async () => {
    const user = await signIn();
    expect((await requireUser()).id).toBe(user.id);
    expect((await requireRole("customer")).id).toBe(user.id);
  });

  it("answer 403 to users without the role", async () => {
    await signIn();
    await expect(requireRole("admin")).rejects.toBeInstanceOf(ForbiddenSignal);
    await expect(requireRole("baker")).rejects.toBeInstanceOf(ForbiddenSignal);
  });

  it("admit admins and bakers", async () => {
    await signIn({ isAdmin: true });
    expect((await requireRole("admin")).roles).toContain("admin");
  });

  it("let only the owner act on a bakery", async () => {
    const user = await signIn();
    const opened = await openBakery(user.id, { name: "Сайхан", slug: "owner-shop", phone: "99112233" });
    if (!opened.ok) throw new Error(opened.error);
    expect((await requireBakeryOwner(opened.value.id)).bakeryId).toBe(opened.value.id);
    expect((await requireRole("baker")).bakeryId).toBe(opened.value.id);
    await expect(requireBakeryOwner("someone-else")).rejects.toBeInstanceOf(ForbiddenSignal);
  });
});

describe("current user and session cookie", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext();
  });

  it("is null without a cookie or with an unknown token", async () => {
    expect(await getCurrentUser()).toBeNull();
    cookieJar.set(SESSION_COOKIE, { value: "bogus", options: {} });
    expect(await getCurrentUser()).toBeNull();
  });

  it("writes an httpOnly, lax cookie (not Secure on a plain-http APP_URL)", async () => {
    await signIn();
    const cookie = cookieJar.get(SESSION_COOKIE)!;
    expect(cookie.options).toMatchObject({ httpOnly: true, sameSite: "lax", secure: false, path: "/" });
    expect(await readSessionToken()).toBe(cookie.value);
    await deleteSessionCookie();
    expect(await readSessionToken()).toBeUndefined();
  });

  it("refreshes the cookie when the session is extended", async () => {
    await signIn();
    const before = cookieJar.get(SESSION_COOKIE)!.options.expires!;
    await db.session.updateMany({ data: { expiresAt: new Date(Date.now() + 24 * 3600_000) } });
    expect(await getCurrentUser()).not.toBeNull();
    expect(cookieJar.get(SESSION_COOKIE)!.options.expires!.getTime()).toBeGreaterThan(before.getTime() - 1000);
    const row = await db.session.findFirstOrThrow();
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 20 * 24 * 3600_000);
  });
});

describe("clientIp", () => {
  it("takes the first X-Forwarded-For entry, then X-Real-IP, else unknown", async () => {
    resetNext({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" });
    expect(await clientIp()).toBe("203.0.113.5");
    resetNext({ "x-real-ip": "198.51.100.2" });
    expect(await clientIp()).toBe("198.51.100.2");
    resetNext();
    expect(await clientIp()).toBe("unknown");
  });
});
