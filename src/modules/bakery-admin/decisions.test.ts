import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { reviewBakery } from "../identity/approve";
import { openBakery } from "../identity/bakery";
import { saveBakeryProfile } from "../identity/bakery-profile";
import { type Admin, adminApprove, adminSetImageHidden, adminSetReviewHidden, adminSuspend, adminUnsuspend, listActions } from "./decisions";
import { ratingSummary } from "../reviews/review";

const profile = {
  address: "БЗД, 26-р хороо",
  legalType: "individual",
  registerNo: "УБ12345678",
  bank: "khan",
  accountNumber: "5012345678",
  accountHolder: "Бат Болд",
};

let admin: Admin;

async function pendingBakery(slug = "adm-shop") {
  const { user } = await createUser({ phone: "+97699110000" });
  const r = await openBakery(user.id, { name: "Сайхан", slug, phone: "88110000" });
  if (!r.ok) throw new Error(r.error);
  await saveBakeryProfile(user.id, profile);
  return { id: r.value.id, owner: user };
}

const version = async (slug: string) => {
  const r = await reviewBakery(slug);
  if (!r.ok) throw new Error(r.error);
  return r.value.reviewedVersion;
};

beforeEach(async () => {
  await resetDatabase();
  await clearNotices();
  const { user } = await createUser({ email: "admin@example.mn", phone: null, name: "Админ Туяа" });
  await db.user.update({ where: { id: user.id }, data: { isAdmin: true } });
  admin = { id: user.id, label: "Админ Туяа" };
});

describe("admin decisions", () => {
  it("approve: opens the shop, logs it, notifies the owner", async () => {
    const { id } = await pendingBakery();
    expect(await adminApprove(admin, "adm-shop", await version("adm-shop"))).toEqual({ ok: true, value: { opened: true } });
    expect((await db.bakery.findUniqueOrThrow({ where: { id } })).status).toBe("approved");
    expect((await listActions(id)).map((a) => [a.action, a.adminLabel])).toEqual([["approve", "Админ Туяа"]]);
    expect((await notices())).toEqual([expect.objectContaining({ to: "+97699110000", text: expect.stringContaining("нээгдлээ") })]);
  });

  it("re-verifying bank details is logged as such, without a notification", async () => {
    const { id, owner } = await pendingBakery();
    await adminApprove(admin, "adm-shop", await version("adm-shop"));
    await saveBakeryProfile(owner.id, { ...profile, accountNumber: "9988776655" });
    await clearNotices();
    expect(await adminApprove(admin, "adm-shop", await version("adm-shop"))).toEqual({ ok: true, value: { opened: false } });
    expect((await listActions(id)).map((a) => a.action)).toEqual(["reverify_bank", "approve"]);
    expect((await notices())).toEqual([]);
  });

  it("a refused decision writes no audit row and sends nothing", async () => {
    const { id, owner } = await pendingBakery();
    const stale = await version("adm-shop");
    await new Promise((r) => setTimeout(r, 5));
    await saveBakeryProfile(owner.id, { ...profile, accountHolder: "Өөр Хүн" });
    expect(await adminApprove(admin, "adm-shop", stale)).toEqual({ ok: false, error: "CHANGED_SINCE_REVIEW" });
    expect(await adminSuspend(admin, "adm-shop", "x")).toEqual({ ok: false, error: "INVALID_REASON" });
    expect(await listActions(id)).toEqual([]);
    expect((await notices())).toEqual([]);
  });

  it("if the audit row cannot be written, the decision is rolled back", async () => {
    const { id } = await pendingBakery();
    const ghost = { id: "no-such-admin", label: "?" };
    await expect(adminSuspend(ghost, "adm-shop", "Шалтгаан байна")).rejects.toThrow();
    expect((await db.bakery.findUniqueOrThrow({ where: { id } })).status).toBe("pending");
    expect((await notices())).toEqual([]);
  });

  it("suspend and unsuspend: reason logged, owner notified both times", async () => {
    const { id } = await pendingBakery();
    await adminApprove(admin, "adm-shop", await version("adm-shop"));
    await clearNotices();

    expect(await adminSuspend(admin, "adm-shop", "Зохисгүй зураг")).toEqual({ ok: true, value: undefined });
    expect((await notices())[0].text).toContain("Шалтгаан: Зохисгүй зураг");
    expect(await adminUnsuspend(admin, "adm-shop")).toEqual({ ok: true, value: { status: "approved" } });
    expect((await notices())[1].text).toContain("нээгдлээ");

    const actions = await listActions(id);
    expect(actions.map((a) => [a.action, a.reason])).toEqual([
      ["unsuspend", null],
      ["suspend", "Зохисгүй зураг"],
      ["approve", null],
    ]);
  });

  it("hiding images is logged with the key; repeating it is not", async () => {
    const { id } = await pendingBakery();
    const key = "k".repeat(22) + ".webp";
    await db.storefrontProfile.create({ data: { bakeryId: id, logoKey: key } });

    expect(await adminSetImageHidden(admin, "adm-shop", key, true)).toEqual({ ok: true, value: { changed: true } });
    expect(await adminSetImageHidden(admin, "adm-shop", key, true)).toEqual({ ok: true, value: { changed: false } });
    expect(await adminSetImageHidden(admin, "adm-shop", key, false)).toEqual({ ok: true, value: { changed: true } });
    expect((await listActions(id)).map((a) => [a.action, a.detail])).toEqual([
      ["unhide_image", key],
      ["hide_image", key],
    ]);
    expect(await adminSetImageHidden(admin, "nope", key, true)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await adminSetImageHidden(admin, "adm-shop", "other.webp", true)).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it("hiding a review takes it out of the average, is logged, and can be undone", async () => {
    const { id } = await pendingBakery();
    const { user: customer } = await createUser();
    const order = await db.order.create({
      data: { code: "ADMR-2345", bakeryId: id, customerId: customer.id, kind: "custom", status: "handed_over", eventDate: new Date(), fulfillment: "pickup" },
    });
    const now = new Date();
    const review = await db.review.create({ data: { orderId: order.id, bakeryId: id, customerId: customer.id, rating: 1, comment: "зохисгүй", createdAt: now, updatedAt: now } });

    expect(await adminSetReviewHidden(admin, "adm-shop", review.id, true)).toEqual({ ok: true, value: { changed: true } });
    expect(await ratingSummary(id)).toBeNull();
    expect(await adminSetReviewHidden(admin, "adm-shop", review.id, true)).toEqual({ ok: true, value: { changed: false } });
    expect(await adminSetReviewHidden(admin, "adm-shop", review.id, false)).toEqual({ ok: true, value: { changed: true } });
    expect(await ratingSummary(id)).toEqual({ average: 1, count: 1 });
    expect((await listActions(id)).map((a) => [a.action, a.detail])).toEqual([
      ["unhide_review", review.id],
      ["hide_review", review.id],
    ]);
    expect(await adminSetReviewHidden(admin, "nope", review.id, true)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await adminSetReviewHidden(admin, "adm-shop", "other", true)).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});
