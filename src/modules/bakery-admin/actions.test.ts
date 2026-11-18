import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { ForbiddenSignal, form, redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const actions = await import("./actions");
const { listActions } = await import("./decisions");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");
const { openBakery } = await import("../identity/bakery");
const { saveBakeryProfile } = await import("../identity/bakery-profile");
const { reviewBakery } = await import("../identity/approve");

async function signIn(userId: string) {
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

async function pendingBakery() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: "act-admin", phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  await saveBakeryProfile(user.id, {
    address: "БЗД, 26-р хороо",
    legalType: "individual",
    registerNo: "УБ12345678",
    bank: "khan",
    accountNumber: "5012345678",
    accountHolder: "Бат Болд",
  });
  return r.value.id;
}

const version = async () => {
  const r = await reviewBakery("act-admin");
  if (!r.ok) throw new Error(r.error);
  return r.value.reviewedVersion.toISOString();
};

const all = [
  () => actions.approveAction({}, form({ slug: "act-admin", version: new Date().toISOString() })),
  () => actions.suspendAction({}, form({ slug: "act-admin", reason: "Шалтгаан байна" })),
  () => actions.unsuspendAction({}, form({ slug: "act-admin" })),
  () => actions.setImageHiddenAction({}, form({ slug: "act-admin", key: "x", hidden: "1" })),
];

describe("bakery-admin actions", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext();
  });

  it("send anonymous visitors to login", async () => {
    for (const call of all) expect(await redirectOf(call)).toMatch(/^\/login/);
  });

  it("refuse signed-in users who are not admins (403), even the bakery owner", async () => {
    await pendingBakery();
    const { user } = await createUser();
    await signIn(user.id);
    for (const call of all) await expect(call()).rejects.toBeInstanceOf(ForbiddenSignal);
  });

  it("let an admin decide, logged under the admin's name and contact", async () => {
    const id = await pendingBakery();
    const { user } = await createUser({ email: "tuyaa@example.mn", phone: null, name: "Туяа" });
    await db.user.update({ where: { id: user.id }, data: { isAdmin: true } });
    await signIn(user.id);

    expect(await actions.approveAction({}, form({ slug: "act-admin", version: await version() }))).toMatchObject({
      notice: expect.stringContaining("Батлагдлаа"),
    });
    expect((await actions.suspendAction({}, form({ slug: "act-admin", reason: "abc" }))).error).toContain("5–500");
    expect(await actions.suspendAction({}, form({ slug: "act-admin", reason: "Зохисгүй агуулга" }))).toMatchObject({
      notice: expect.stringContaining("Түр хаагдлаа"),
    });
    expect((await actions.approveAction({}, form({ slug: "act-admin", version: "garbage" }))).error).toContain("дахин ачаалж");
    expect(await actions.unsuspendAction({}, form({ slug: "act-admin" }))).toMatchObject({ notice: expect.stringContaining("Дахин нээгдлээ") });
    expect((await actions.setImageHiddenAction({}, form({ slug: "act-admin", key: "nope.webp", hidden: "1" }))).error).toContain("олдсонгүй");

    const log = await listActions(id);
    expect(log.map((a) => a.action)).toEqual(["unsuspend", "suspend", "approve"]);
    expect(log[0].adminLabel).toBe("Туяа · tuyaa@example.mn");
  });
});
