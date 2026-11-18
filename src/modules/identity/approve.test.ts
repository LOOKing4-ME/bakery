import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { approveBakery, reviewBakery } from "./approve";
import { openBakery } from "./bakery";
import { saveBakeryProfile } from "./bakery-profile";
import { getBakeryPayoutAccount } from "./payout-account";

const profile = {
  address: "БЗД, 26-р хороо",
  legalType: "individual",
  registerNo: "УБ12345678",
  bank: "khan",
  accountNumber: "5012345678",
  accountHolder: "Бат Болд",
};

async function bakery(opts: { slug?: string; complete?: boolean } = {}) {
  const { user } = await createUser();
  const slug = opts.slug ?? `shop-${user.id.slice(-6)}`;
  const opened = await openBakery(user.id, { name: "Сайхан", slug, phone: "99112233" });
  if (!opened.ok) throw new Error(opened.error);
  if (opts.complete !== false) await saveBakeryProfile(user.id, profile);
  return { user, slug, id: opened.value.id };
}

describe("reviewBakery", () => {
  beforeEach(resetDatabase);

  it("shows what an admin checks, with the account masked", async () => {
    const { slug } = await bakery();
    const r = await reviewBakery(slug);
    expect(r).toEqual({
      ok: true,
      value: expect.objectContaining({
        slug,
        status: "pending",
        legalType: "individual",
        registerNo: "УБ12345678",
        bank: "khan",
        accountMasked: "•••• 5678",
        accountHolder: "Бат Болд",
        bankVerified: false,
        complete: true,
      }),
    });
    expect(JSON.stringify(r)).not.toContain("5012345678");
  });

  it("reports an unknown slug", async () => {
    expect(await reviewBakery("nope")).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});

describe("approveBakery", () => {
  beforeEach(resetDatabase);

  it("approves a pending bakery and verifies its bank details", async () => {
    const { slug } = await bakery();
    expect(await approveBakery(slug)).toMatchObject({ ok: true, value: { status: "approved", bankVerified: true, opened: true } });
    expect(await db.bakery.findUniqueOrThrow({ where: { slug } })).toMatchObject({
      status: "approved",
      bankVerified: true,
    });
  });

  it("refuses a draft with an incomplete profile", async () => {
    const { slug } = await bakery({ complete: false });
    expect(await approveBakery(slug)).toEqual({ ok: false, error: "INCOMPLETE" });
    expect((await db.bakery.findUniqueOrThrow({ where: { slug } })).status).toBe("draft");
  });

  it("re-verifies an approved bakery whose bank details changed", async () => {
    const { user, slug } = await bakery();
    await approveBakery(slug);
    await saveBakeryProfile(user.id, { ...profile, accountNumber: "9988776655" });
    expect((await db.bakery.findUniqueOrThrow({ where: { slug } })).bankVerified).toBe(false);
    expect(await approveBakery(slug)).toMatchObject({ ok: true, value: { status: "approved", bankVerified: true, opened: false } });
  });

  it("refuses when the owner changed the details after the admin reviewed them", async () => {
    const { user, slug } = await bakery();
    const review = await reviewBakery(slug);
    if (!review.ok) throw new Error(review.error);
    await new Promise((r) => setTimeout(r, 5)); // ensure a later updatedAt
    await saveBakeryProfile(user.id, { ...profile, accountHolder: "Өөр Хүн" });
    expect(await approveBakery(slug, review.value.reviewedVersion)).toEqual({
      ok: false,
      error: "CHANGED_SINCE_REVIEW",
    });
    const fresh = await reviewBakery(slug);
    if (!fresh.ok) throw new Error(fresh.error);
    expect((await approveBakery(slug, fresh.value.reviewedVersion)).ok).toBe(true);
  });

  it("has nothing to do for an approved, verified bakery", async () => {
    const { slug } = await bakery();
    await approveBakery(slug);
    expect(await approveBakery(slug)).toEqual({ ok: false, error: "ALREADY_APPROVED" });
  });

  it("does not reopen a suspended bakery", async () => {
    const { slug } = await bakery();
    await db.bakery.update({ where: { slug }, data: { status: "suspended" } });
    expect(await approveBakery(slug)).toEqual({ ok: false, error: "SUSPENDED" });
  });

  it("reports an unknown slug", async () => {
    expect(await approveBakery("nope")).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});

describe("getBakeryPayoutAccount", () => {
  beforeEach(resetDatabase);

  it("returns the decrypted account with its verification state", async () => {
    const { id, slug } = await bakery();
    expect(await getBakeryPayoutAccount(id)).toEqual({
      bank: "khan",
      accountNumber: "5012345678",
      holderName: "Бат Болд",
      verified: false,
    });
    await approveBakery(slug);
    expect((await getBakeryPayoutAccount(id))?.verified).toBe(true);
  });

  it("is null without an account or for an unknown bakery", async () => {
    const { id } = await bakery({ complete: false });
    expect(await getBakeryPayoutAccount(id)).toBeNull();
    expect(await getBakeryPayoutAccount("missing")).toBeNull();
  });
});
