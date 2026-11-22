import { beforeEach, describe, expect, it } from "vitest";
import { encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { bakeryPayouts, payoutQueue, recordPayout, revealPayoutAccount } from "./payouts";

const NOW = new Date("2026-11-23T02:00:00Z");
const HOUR = 3_600_000;
const ago = (h: number) => new Date(NOW.getTime() - h * HOUR);

let seq = 0;
async function bakery(opts: { verified?: boolean } = {}) {
  seq += 1;
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: `Шилжүүлэг ${seq}`, slug: `po-shop-${seq}`, phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  await db.bakery.update({
    where: { id: b.value.id },
    data: {
      status: "approved",
      bank: "khan",
      accountNoEnc: encrypt("5012345678"),
      accountLast4: "5678",
      accountHolder: "Б. Тогооч",
      bankVerified: opts.verified ?? true,
    },
  });
  return { owner, bakeryId: b.value.id };
}

/** A handed-over order worth `amount`, handed over `hoursAgo`, with its ledger rows. */
async function handedOver(bakeryId: string, amount: number, hoursAgo: number) {
  seq += 1;
  const { user: customer } = await createUser();
  const order = await db.order.create({
    data: {
      code: `PO-${seq}`, // unique is enough: never opened by code here
      bakeryId,
      customerId: customer.id,
      kind: "custom",
      status: "handed_over",
      handedOverAt: ago(hoursAgo),
      closedAt: ago(hoursAgo),
      eventDate: new Date("2026-11-20T00:00:00Z"),
      fulfillment: "pickup",
    },
  });
  await db.ledgerEntry.create({ data: { bakeryId, orderId: order.id, type: "deposit", amount } });
  return order;
}

const admin = async () => {
  const { user } = await createUser({ name: "Админ" });
  await db.user.update({ where: { id: user.id }, data: { isAdmin: true } });
  return { id: user.id, label: "Админ · admin@example.mn" };
};

beforeEach(async () => {
  await resetDatabase();
  await clearNotices();
});

describe("payoutQueue", () => {
  it("lists bakeries with money, payable only 48 hours after handover, account masked", async () => {
    const a = await bakery();
    await handedOver(a.bakeryId, 50000, 49);
    await handedOver(a.bakeryId, 30000, 10);
    const b = await bakery({ verified: false });
    await handedOver(b.bakeryId, 20000, 72);
    await bakery(); // nothing owed: not listed

    const rows = await payoutQueue(NOW);
    expect(rows).toEqual([
      expect.objectContaining({ bakeryId: a.bakeryId, payable: 50000, held: 30000, bankVerified: true, bank: "Хаан банк", accountLast4: "5678" }),
      expect.objectContaining({ bakeryId: b.bakeryId, payable: 20000, held: 0, bankVerified: false }),
    ]);
    expect(JSON.stringify(rows)).not.toContain("5012345678");
  });
});

describe("revealPayoutAccount", () => {
  it("gives the full account to an admin and writes it to the audit log", async () => {
    const a = await bakery();
    const who = await admin();
    expect(await revealPayoutAccount(who, a.bakeryId)).toEqual({
      ok: true,
      value: { bank: "Хаан банк", accountNumber: "5012345678", holderName: "Б. Тогооч" },
    });
    expect(await db.adminAction.findMany()).toEqual([
      expect.objectContaining({ adminId: who.id, adminLabel: who.label, bakeryId: a.bakeryId, action: "reveal_payout_account" }),
    ]);
    expect(await revealPayoutAccount(who, "nope")).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});

describe("recordPayout", () => {
  it("records a bank transfer: payout, ledger, audit row, a notification to the тогооч", async () => {
    const a = await bakery();
    await handedOver(a.bakeryId, 50000, 49);
    const who = await admin();
    const r = await recordPayout(who, a.bakeryId, { amount: "50000", bankRef: "TX-778899" }, NOW);
    expect(r).toEqual({ ok: true, value: { payoutId: expect.any(String) } });
    expect(await db.payout.findFirstOrThrow()).toMatchObject({ bakeryId: a.bakeryId, amount: 50000, bankRef: "TX-778899", adminId: who.id });
    expect((await payoutQueue(NOW)).find((x) => x.bakeryId === a.bakeryId)).toBeUndefined();
    expect(await db.adminAction.findFirstOrThrow({ where: { action: "record_payout" } })).toMatchObject({ detail: "50000 TX-778899" });
    expect(await notices()).toEqual([{ to: a.owner.phone, text: expect.stringContaining("50,000₮"), href: "/dashboard/payouts" }]);
  });

  it("refuses more than is payable, an unverified account, a bad reference and a reference used twice", async () => {
    const a = await bakery();
    await handedOver(a.bakeryId, 50000, 49);
    await handedOver(a.bakeryId, 30000, 1);
    const who = await admin();
    expect(await recordPayout(who, a.bakeryId, { amount: "80000", bankRef: "TX-1" }, NOW)).toEqual({ ok: false, error: "MORE_THAN_PAYABLE" });
    for (const input of [{ amount: "0", bankRef: "TX-1" }, { amount: "1.5", bankRef: "TX-1" }, { amount: "100", bankRef: "x" }]) {
      expect(await recordPayout(who, a.bakeryId, input, NOW)).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    expect((await recordPayout(who, a.bakeryId, { amount: "20000", bankRef: "TX-1" }, NOW)).ok).toBe(true);
    expect(await recordPayout(who, a.bakeryId, { amount: "20000", bankRef: "TX-1" }, NOW)).toEqual({ ok: false, error: "DUPLICATE_REFERENCE" });

    const b = await bakery({ verified: false });
    await handedOver(b.bakeryId, 20000, 72);
    expect(await recordPayout(who, b.bakeryId, { amount: "20000", bankRef: "TX-2" }, NOW)).toEqual({ ok: false, error: "BANK_NOT_VERIFIED" });
    expect(await recordPayout(who, "nope", { amount: "20000", bankRef: "TX-3" }, NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it("two admins at once cannot pay out the same money twice", async () => {
    const a = await bakery();
    await handedOver(a.bakeryId, 50000, 49);
    const who = await admin();
    const results = await Promise.all([
      recordPayout(who, a.bakeryId, { amount: "50000", bankRef: "TX-A" }, NOW),
      recordPayout(who, a.bakeryId, { amount: "50000", bankRef: "TX-B" }, NOW),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.payout.count()).toBe(1);
  });
});

describe("bakeryPayouts", () => {
  it("shows the тогооч what is ready, what is held and what was sent", async () => {
    const a = await bakery();
    await handedOver(a.bakeryId, 50000, 49);
    await handedOver(a.bakeryId, 30000, 10);
    const who = await admin();
    await recordPayout(who, a.bakeryId, { amount: "20000", bankRef: "TX-9" }, NOW);
    expect(await bakeryPayouts(a.bakeryId, NOW)).toEqual({
      payable: 30000,
      held: 30000,
      account: { bank: "Хаан банк", accountLast4: "5678", verified: true },
      payouts: [{ amount: 20000, bankRef: "TX-9", at: NOW }],
    });
  });
});

describe("payouts edge cases", () => {
  it("lists a bakery without an account (nothing to reveal) and shows the тогооч no account", async () => {
    const { user: owner } = await createUser();
    const b = await openBakery(owner.id, { name: "Дансгүй", slug: "po-noacct", phone: "99110000" });
    if (!b.ok) throw new Error(b.error);
    await handedOver(b.value.id, 10000, 72);
    expect((await payoutQueue(NOW))[0]).toMatchObject({ bakeryId: b.value.id, bank: null, accountLast4: null, bankVerified: false, payable: 10000 });
    expect((await bakeryPayouts(b.value.id, NOW)).account).toBeNull();
  });

  it("orders the queue by what is payable, then by name", async () => {
    const a = await bakery();
    const b = await bakery();
    const c = await bakery();
    await handedOver(a.bakeryId, 10000, 72);
    await handedOver(b.bakeryId, 90000, 72);
    await handedOver(c.bakeryId, 10000, 72);
    expect((await payoutQueue(NOW)).map((r) => r.bakeryId)).toEqual([b.bakeryId, a.bakeryId, c.bakeryId]);
  });
});

describe("disputed orders", () => {
  it("are not payable while the dispute is open", async () => {
    const a = await bakery();
    const o = await handedOver(a.bakeryId, 50000, 72);
    await db.dispute.create({ data: { orderId: o.id, customerId: o.customerId, reason: "Торт ирээгүй" } });
    expect((await payoutQueue(NOW))[0]).toMatchObject({ payable: 0, held: 50000 });
    const who = await admin();
    expect(await recordPayout(who, a.bakeryId, { amount: "50000", bankRef: "TX-D" }, NOW)).toEqual({ ok: false, error: "MORE_THAN_PAYABLE" });
    await db.dispute.update({ where: { orderId: o.id }, data: { status: "rejected", resolvedAt: NOW } });
    expect((await payoutQueue(NOW))[0]).toMatchObject({ payable: 50000, held: 0 });
  });
});
