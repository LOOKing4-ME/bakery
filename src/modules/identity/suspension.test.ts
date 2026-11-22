import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "./bakery";
import { saveBakeryProfile } from "./bakery-profile";
import { suspendBakery, unsuspendBakery } from "./suspension";

const profile = {
  address: "БЗД, 26-р хороо",
  legalType: "individual",
  registerNo: "УБ12345678",
  bank: "khan",
  accountNumber: "5012345678",
  accountHolder: "Бат Болд",
};

async function bakery(status: "draft" | "pending" | "approved" | "suspended", complete = true) {
  const { user } = await createUser({ phone: "+97699112200" });
  const r = await openBakery(user.id, { name: "Сайхан", slug: "s-shop", phone: "88112233" });
  if (!r.ok) throw new Error(r.error);
  if (complete) await saveBakeryProfile(user.id, profile);
  await db.bakery.update({ where: { id: r.value.id }, data: { status } });
  return r.value.id;
}

describe("suspendBakery", () => {
  beforeEach(resetDatabase);

  it.each(["approved", "pending"] as const)("suspends a %s bakery with a reason", async (status) => {
    const id = await bakery(status);
    expect(await suspendBakery("s-shop", "  Зохисгүй зураг  ")).toEqual({ ok: true, value: { bakeryId: id, reason: "Зохисгүй зураг" } });
    expect(await db.bakery.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: "suspended",
      suspendedReason: "Зохисгүй зураг",
    });
  });

  it.each([
    ["too short", "abc"],
    ["too long", "x".repeat(501)],
    ["missing", undefined],
  ])("needs a reason (%s)", async (_label, reason) => {
    await bakery("approved");
    expect(await suspendBakery("s-shop", reason)).toEqual({ ok: false, error: "INVALID_REASON" });
  });

  it("refuses drafts, already suspended and unknown bakeries", async () => {
    await bakery("draft", false);
    expect(await suspendBakery("s-shop", "Шалтгаан байна")).toEqual({ ok: false, error: "INVALID_STATE" });
    await db.bakery.updateMany({ data: { status: "suspended" } });
    expect(await suspendBakery("s-shop", "Шалтгаан байна")).toEqual({ ok: false, error: "INVALID_STATE" });
    expect(await suspendBakery("nope", "Шалтгаан байна")).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it("rolls back with the caller's transaction", async () => {
    const id = await bakery("approved");
    await expect(
      db.$transaction(async (tx) => {
        await suspendBakery("s-shop", "Шалтгаан байна", tx);
        throw new Error("audit failed");
      }),
    ).rejects.toThrow("audit failed");
    expect((await db.bakery.findUniqueOrThrow({ where: { id } })).status).toBe("approved");
  });
});

describe("unsuspendBakery", () => {
  beforeEach(resetDatabase);

  it("reopens a complete bakery as approved and clears the reason", async () => {
    const id = await bakery("approved");
    await suspendBakery("s-shop", "Шалтгаан байна");
    expect(await unsuspendBakery("s-shop")).toEqual({ ok: true, value: { bakeryId: id, status: "approved" } });
    expect(await db.bakery.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "approved", suspendedReason: null });
  });

  it("sends an incomplete bakery back to review", async () => {
    await bakery("suspended", false);
    expect(await unsuspendBakery("s-shop")).toMatchObject({ ok: true, value: { status: "pending" } });
  });

  it("only works on suspended bakeries", async () => {
    await bakery("approved");
    expect(await unsuspendBakery("s-shop")).toEqual({ ok: false, error: "INVALID_STATE" });
    expect(await unsuspendBakery("nope")).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});

