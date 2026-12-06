import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { db } = await import("@/lib/db");
const { resetDatabase } = await import("../../../../test/db");
const { createUser } = await import("../../../../test/factories");
const { redirectOf, resetNext } = await import("../../../../test/next-mock");
const { createSession } = await import("@/modules/identity/session");
const { setSessionCookie } = await import("@/modules/identity/session-cookie");
const { GET } = await import("./route");

const open = (id: string) => GET(new Request(`http://test/notifications/${id}`), { params: Promise.resolve({ id }) });

async function signIn(userId: string | null) {
  resetNext({ "x-pathname": "/notifications/x" });
  if (!userId) return;
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

describe("GET /notifications/[id]", () => {
  beforeEach(resetDatabase);

  it("marks the user's notification read and goes to its page", async () => {
    const { user } = await createUser();
    const n = await db.notification.create({ data: { userId: user.id, text: "Үнийн санал ирлээ", href: "/orders/K7Q2-M9XD" } });
    await signIn(user.id);
    expect(await redirectOf(() => open(n.id))).toBe("/orders/K7Q2-M9XD");
    expect((await db.notification.findUniqueOrThrow({ where: { id: n.id } })).readAt).not.toBeNull();
  });

  it("is 404 for someone else's notification and sends visitors to log in", async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    const n = await db.notification.create({ data: { userId: user.id, text: "x", href: "/orders/K7Q2-M9XD" } });
    await signIn(other.id);
    expect((await open(n.id)).status).toBe(404);
    expect((await db.notification.findUniqueOrThrow({ where: { id: n.id } })).readAt).toBeNull();
    await signIn(null);
    expect(await redirectOf(() => open(n.id))).toMatch(/^\/login/);
  });
});
