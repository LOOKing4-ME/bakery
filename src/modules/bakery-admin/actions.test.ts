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
  () => actions.setReviewHiddenAction({}, form({ slug: "act-admin", reviewId: "x", hidden: "1" })),
  () => actions.featuredAction({}, form({ bakeryId: "x", op: "add" })),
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
    expect((await actions.setReviewHiddenAction({}, form({ slug: "act-admin", reviewId: "nope", hidden: "1" }))).error).toContain("Үнэлгээ олдсонгүй");
    const { user: customer } = await createUser();
    const order = await db.order.create({
      data: { code: "ACTR-2345", bakeryId: id, customerId: customer.id, kind: "custom", status: "handed_over", eventDate: new Date(), fulfillment: "pickup" },
    });
    const at = new Date();
    const review = await db.review.create({ data: { orderId: order.id, bakeryId: id, customerId: customer.id, rating: 2, createdAt: at, updatedAt: at } });
    expect(await actions.setReviewHiddenAction({}, form({ slug: "act-admin", reviewId: review.id, hidden: "1" }))).toMatchObject({ notice: "Үнэлгээ нуугдлаа." });
    expect(await actions.setReviewHiddenAction({}, form({ slug: "act-admin", reviewId: review.id, hidden: "0" }))).toMatchObject({ notice: "Үнэлгээ дахин харагдана." });

    const log = await listActions(id);
    expect(log.map((a) => a.action)).toEqual(["unhide_review", "hide_review", "unsuspend", "suspend", "approve"]);
    expect(log[0].adminLabel).toBe("Туяа · tuyaa@example.mn");
  });

  it("cover the remaining outcomes: re-verify, pending reopen, refusals, image toggles, phone-only admins", async () => {
    const id = await pendingBakery();
    const { user } = await createUser({ phone: "+97699887766", name: "Болд" });
    await db.user.update({ where: { id: user.id }, data: { isAdmin: true, email: null } });
    await signIn(user.id);

    // Reopening a suspended shop whose profile is no longer complete sends it back to the queue, not open.
    await actions.suspendAction({}, form({ slug: "act-admin", reason: "Шалгаж байна" }));
    expect((await actions.approveAction({}, form({ slug: "act-admin", version: await version() }))).error).toContain("Түр хаагдсан");
    const { address } = await db.bakery.update({ where: { id }, data: { address: null }, select: { address: true } });
    expect(address).toBeNull();
    expect((await actions.unsuspendAction({}, form({ slug: "act-admin" }))).notice).toContain("дараалалд");
    await db.bakery.update({ where: { id }, data: { address: "БЗД, 26-р хороо" } });
    expect((await actions.unsuspendAction({}, form({ slug: "act-admin" }))).error).toContain("төлөвт");
    expect((await actions.suspendAction({}, form({ slug: "missing-shop", reason: "Шалгаж байна" }))).error).toContain("олдсонгүй");
    // A form without fields reads as empty strings.
    expect((await actions.suspendAction({}, new FormData())).error).toBeDefined();

    // Approve, then a bank change is re-verified with a different notice.
    await actions.approveAction({}, form({ slug: "act-admin", version: await version() }));
    await db.bakery.update({ where: { id }, data: { bankVerified: false } });
    expect((await actions.approveAction({}, form({ slug: "act-admin", version: await version() }))).notice).toContain("Данс баталгаажлаа");

    // Hide and show a real image.
    await db.portfolioItem.create({ data: { bakeryId: id, imageKey: "pf/a.webp", caption: "Хурим", eventType: "wedding" } });
    expect((await actions.setImageHiddenAction({}, form({ slug: "act-admin", key: "pf/a.webp", hidden: "1" }))).notice).toContain("нуугдлаа");
    expect((await actions.setImageHiddenAction({}, form({ slug: "act-admin", key: "pf/a.webp", hidden: "0" }))).notice).toContain("дахин харагдана");

    const log = await listActions(id);
    expect(log.map((a) => a.action)).toEqual(["unhide_image", "hide_image", "reverify_bank", "approve", "unsuspend", "suspend"]);
    expect(log[0].adminLabel).toBe("Болд · +97699887766");
  });

  it("let an admin pick the home page's bakeries, every change saved and logged", async () => {
    const id = await pendingBakery();
    await db.bakery.update({ where: { id }, data: { status: "approved" } });
    const { user } = await createUser({ email: "tuyaa@example.mn", phone: null, name: "Туяа" });
    await db.user.update({ where: { id: user.id }, data: { isAdmin: true } });
    await signIn(user.id);
    const feature = (op: string, bakeryId = id) => actions.featuredAction({}, form({ bakeryId, op }));

    expect((await feature("add")).error).toContain("зураггүй");
    await db.product.create({ data: { bakeryId: id, name: "Торт", price: 1000, imageKeys: ["p.webp"] } });
    expect(await feature("add")).toMatchObject({ notice: "Нэмэгдлээ." });
    expect((await feature("add")).error).toContain("Аль хэдийн");
    expect((await feature("up")).error).toContain("Цааш");
    expect((await feature("jump")).error).toContain("танигдсангүй");
    expect((await feature("add", "missing")).error).toContain("олдсонгүй");
    expect(await feature("remove")).toMatchObject({ notice: "Хасагдлаа." });
    expect((await feature("remove")).error).toContain("Жагсаалтад алга");

    const log = await listActions(id);
    expect(log.map((a) => [a.action, a.detail])).toEqual([
      ["feature_remove", null],
      ["feature_add", "1"],
    ]);
    expect(await db.featuredBakery.count()).toBe(0);
  });
});
