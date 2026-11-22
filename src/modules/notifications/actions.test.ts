import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { markAllReadAction } = await import("./actions");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");

describe("markAllReadAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/notifications" });
  });

  it("sends visitors to log in, and marks only the signed-in user's notifications", async () => {
    expect(await redirectOf(() => markAllReadAction())).toMatch(/^\/login/);
    const { user } = await createUser();
    const { user: other } = await createUser();
    await db.notification.createMany({ data: [{ userId: user.id, text: "1", href: "/" }, { userId: other.id, text: "2", href: "/" }] });
    const { token, expiresAt } = await createSession(user.id);
    await setSessionCookie(token, expiresAt);
    await markAllReadAction();
    expect(await db.notification.count({ where: { readAt: null } })).toBe(1);
    expect(await db.notification.count({ where: { userId: other.id, readAt: null } })).toBe(1);
  });
});
