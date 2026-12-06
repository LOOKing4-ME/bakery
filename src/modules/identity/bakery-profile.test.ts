import { BankCode as PrismaBankCode } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "./bakery";
import { isProfileComplete, saveBakeryProfile } from "./bakery-profile";
import { BANKS } from "./legal";

const profile = {
  address: " БЗД, 26-р хороо, 15-р байр ",
  legalType: "individual",
  registerNo: "уб12345678",
  bank: "khan",
  accountNumber: "5012 3456 78",
  accountHolder: " Бат Болд ",
};

async function bakeryOwner() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: `shop-${user.id.slice(-6)}`, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  return { user, bakery: r.value };
}

describe("saveBakeryProfile", () => {
  beforeEach(resetDatabase);

  it("bank list matches the database enum", () => {
    expect(Object.keys(BANKS).sort()).toEqual(Object.values(PrismaBankCode).sort());
  });

  it("saves a complete profile, encrypts the account and moves draft to pending", async () => {
    const { user } = await bakeryOwner();
    const r = await saveBakeryProfile(user.id, profile);
    expect(r.ok).toBe(true);

    const bakery = await db.bakery.findFirstOrThrow();
    expect(bakery).toMatchObject({
      status: "pending",
      address: "БЗД, 26-р хороо, 15-р байр",
      legalType: "individual",
      registerNo: "УБ12345678",
      bank: "khan",
      accountLast4: "5678",
      accountHolder: "Бат Болд",
      bankVerified: false,
    });
    expect(decrypt(bakery.accountNoEnc!)).toBe("5012345678");
    expect(isProfileComplete(bakery)).toBe(true);

    // The plaintext account number appears nowhere in the row.
    const [raw] = await db.$queryRaw<Record<string, unknown>[]>`SELECT * FROM "Bakery"`;
    expect(JSON.stringify(raw)).not.toContain("5012345678");
  });

  it("keeps the stored account when the field is left empty on a later save", async () => {
    const { user } = await bakeryOwner();
    await saveBakeryProfile(user.id, profile);
    await db.bakery.updateMany({ data: { bankVerified: true } });

    const r = await saveBakeryProfile(user.id, { ...profile, accountNumber: "", address: "Шинэ хаяг 1" });
    expect(r.ok).toBe(true);
    const bakery = await db.bakery.findFirstOrThrow();
    expect(decrypt(bakery.accountNoEnc!)).toBe("5012345678");
    expect(bakery.bankVerified).toBe(true); // nothing about the bank changed
    expect(bakery.address).toBe("Шинэ хаяг 1");
  });

  it.each([
    ["account number", { accountNumber: "9988776655" }],
    ["bank", { bank: "golomt" }],
    ["account holder", { accountHolder: "Өөр Хүн" }],
  ])("changing the %s resets bank verification", async (_label, change) => {
    const { user } = await bakeryOwner();
    await saveBakeryProfile(user.id, profile);
    await db.bakery.updateMany({ data: { bankVerified: true, status: "approved" } });

    expect((await saveBakeryProfile(user.id, { ...profile, accountNumber: "", ...change })).ok).toBe(true);
    const bakery = await db.bakery.findFirstOrThrow();
    expect(bakery.bankVerified).toBe(false);
    expect(bakery.status).toBe("approved"); // the shop stays open; payouts wait for re-verification
  });

  it("re-entering the same account number does not reset verification", async () => {
    const { user } = await bakeryOwner();
    await saveBakeryProfile(user.id, profile);
    await db.bakery.updateMany({ data: { bankVerified: true } });
    await saveBakeryProfile(user.id, { ...profile, accountNumber: "5012345678" });
    expect((await db.bakery.findFirstOrThrow()).bankVerified).toBe(true);
  });

  it("requires an account number on the first save", async () => {
    const { user } = await bakeryOwner();
    expect(await saveBakeryProfile(user.id, { ...profile, accountNumber: "" })).toEqual({
      ok: false,
      error: "ACCOUNT_REQUIRED",
    });
    expect((await db.bakery.findFirstOrThrow()).status).toBe("draft");
  });

  it("accepts an LLC with a 7-digit register number and an IBAN", async () => {
    const { user } = await bakeryOwner();
    const r = await saveBakeryProfile(user.id, {
      ...profile,
      legalType: "llc",
      registerNo: "1234567",
      accountNumber: "MN21 0005 0050 5123 4567",
    });
    expect(r.ok).toBe(true);
    expect((await db.bakery.findFirstOrThrow()).accountLast4).toBe("4567");
  });

  it.each([
    ["register number not matching the legal type", { legalType: "llc" }, "INVALID_REGISTER_NO"],
    ["bad account", { accountNumber: "12" }, "INVALID_ACCOUNT"],
    ["unknown bank", { bank: "nope" }, "INVALID_INPUT"],
    ["unknown legal type", { legalType: "ngo" }, "INVALID_INPUT"],
    ["short address", { address: "x" }, "INVALID_INPUT"],
    ["empty holder", { accountHolder: " " }, "INVALID_INPUT"],
  ])("rejects %s", async (_label, change, error) => {
    const { user } = await bakeryOwner();
    expect(await saveBakeryProfile(user.id, { ...profile, ...change })).toEqual({ ok: false, error });
    expect((await db.bakery.findFirstOrThrow()).status).toBe("draft");
  });

  it("refuses users without a bakery", async () => {
    const { user } = await createUser();
    expect(await saveBakeryProfile(user.id, profile)).toEqual({ ok: false, error: "NO_BAKERY" });
  });
});
