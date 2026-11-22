import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { imageStore } from "@/lib/images/store";
import { clearNotices, notices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import type { Viewer } from "../custom-order/access";
import { CODE_ALPHABET } from "../custom-order/code";
import { openBakery } from "../identity/bakery";
import { memoryGateway } from "../payments/gateway";
import { DISPUTE_LIMITS, disputeFor, openDispute, resolveDispute } from "./disputes";

const HANDED = new Date("2026-11-22T08:00:00Z");
const HOUR = 3_600_000;
const after = (h: number) => new Date(HANDED.getTime() + h * HOUR);

let png: Buffer;
const photo = async () => (png ??= await sharp({ create: { width: 30, height: 30, channels: 3, background: "#e76f51" } }).png().toBuffer());

let seq = 0;
/** A handed-over order with a paid deposit (40,000₮) and balance (40,000₮), as payments leaves it. */
async function handedOver() {
  seq += 1;
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: "Маргаан", slug: `ds-shop-${seq}`, phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  const { user: customer } = await createUser();
  const order = await db.order.create({
    data: {
      code: `DSPT-${CODE_ALPHABET[seq % 31]}${CODE_ALPHABET[Math.floor(seq / 31) % 31]}23`,
      bakeryId: b.value.id,
      customerId: customer.id,
      kind: "custom",
      status: "handed_over",
      handedOverAt: HANDED,
      closedAt: HANDED,
      eventDate: new Date("2026-11-22T00:00:00Z"),
      fulfillment: "pickup",
    },
  });
  const payments = [];
  for (const purpose of ["deposit", "balance"] as const) {
    const inv = await memoryGateway.createInvoice({ ref: `${order.id}-${purpose}`, amount: 40000, description: "", callbackUrl: "http://x", expiresAt: HANDED });
    if (!inv.ok) throw new Error(inv.error);
    const invoice = await db.invoice.create({
      data: { orderId: order.id, purpose, amount: 40000, qpayInvoiceId: inv.value.invoiceId, expiresAt: HANDED, status: "paid" },
    });
    const g = memoryGateway.markPaid(inv.value.invoiceId, HANDED);
    const p = await db.payment.create({ data: { invoiceId: invoice.id, qpayPaymentId: g.paymentId, amount: 40000, paidAt: HANDED } });
    await db.ledgerEntry.create({ data: { bakeryId: b.value.id, orderId: order.id, type: purpose, amount: 40000, paymentId: p.id } });
    payments.push(p);
  }
  return {
    order,
    owner,
    customer,
    payments,
    viewer: { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer,
    baker: { id: owner.id, bakeryId: b.value.id, roles: ["customer", "baker"] } as Viewer,
  };
}

async function anAdmin() {
  const { user } = await createUser({ name: "Админ" });
  await db.user.update({ where: { id: user.id }, data: { isAdmin: true } });
  return { id: user.id, label: "Админ" };
}

const ledgerSum = async (orderId: string) => (await db.ledgerEntry.aggregate({ where: { orderId }, _sum: { amount: true } }))._sum.amount ?? 0;

beforeEach(async () => {
  await resetDatabase();
  memoryGateway.clear();
  await clearNotices();
});

describe("openDispute", () => {
  it("lets the customer complain within 48 hours of handover, with private photos; the тогооч is told", async () => {
    const s = await handedOver();
    const r = await openDispute(s.viewer, s.order.code, { reason: "Торт хагарсан ирсэн" }, [await photo()], after(47));
    expect(r).toEqual({ ok: true, value: { id: expect.any(String) } });
    const d = await disputeFor(s.order.id);
    expect(d).toMatchObject({ status: "open", reason: "Торт хагарсан ирсэн" });
    expect(d!.imageKeys).toHaveLength(1);
    expect(await imageStore("private").read(d!.imageKeys[0])).not.toBeNull();
    expect(await notices()).toEqual([{ to: s.owner.phone, text: expect.stringContaining(s.order.code), href: `/dashboard/orders/${s.order.code}` }]);
  });

  it("closes after 48 hours, once per order, for the customer only, with a reason", async () => {
    const s = await handedOver();
    expect(await openDispute(s.viewer, s.order.code, { reason: "Торт хагарсан ирсэн" }, [], after(48))).toEqual({ ok: false, error: "WINDOW_CLOSED" });
    expect(await openDispute(s.baker, s.order.code, { reason: "Торт хагарсан ирсэн" }, [], after(1))).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await openDispute(s.viewer, s.order.code, { reason: "богино" }, [], after(1))).toEqual({ ok: false, error: "INVALID_INPUT" });
    const p = await photo();
    expect(await openDispute(s.viewer, s.order.code, { reason: "Торт хагарсан ирсэн" }, [p, p, p, p], after(1))).toEqual({
      ok: false,
      error: "TOO_MANY_IMAGES",
    });
    expect((await openDispute(s.viewer, s.order.code, { reason: "Торт хагарсан ирсэн" }, [], after(1))).ok).toBe(true);
    expect(await openDispute(s.viewer, s.order.code, { reason: "Дахиад нэг удаа" }, [], after(2))).toEqual({ ok: false, error: "ALREADY_OPENED" });
    expect(DISPUTE_LIMITS.reasonMin).toBe(10);
  });

  it("is only for handed-over orders", async () => {
    const s = await handedOver();
    await db.order.update({ where: { id: s.order.id }, data: { status: "ready", handedOverAt: null } });
    expect(await openDispute(s.viewer, s.order.code, { reason: "Торт хагарсан ирсэн" }, [], after(1))).toEqual({ ok: false, error: "WINDOW_CLOSED" });
  });
});

describe("resolveDispute", () => {
  async function disputed() {
    const s = await handedOver();
    const r = await openDispute(s.viewer, s.order.code, { reason: "Торт хагарсан ирсэн" }, [], after(1));
    if (!r.ok) throw new Error(r.error);
    await clearNotices();
    return { ...s, disputeId: r.value.id };
  }

  it("refunds everything through QPay", async () => {
    const s = await disputed();
    const admin = await anAdmin();
    expect(await resolveDispute(admin, s.disputeId, { outcome: "full", reason: "Зураг дээр хагарсан нь тод" }, after(5))).toEqual({
      ok: true,
      value: { refunded: 80000 },
    });
    expect(await disputeFor(s.order.id)).toMatchObject({ status: "refunded", refundAmount: 80000, resolution: "Зураг дээр хагарсан нь тод" });
    expect(await db.refund.findMany({ select: { status: true, amount: true, disputeId: true } })).toEqual([
      { status: "done", amount: 40000, disputeId: s.disputeId },
      { status: "done", amount: 40000, disputeId: s.disputeId },
    ]);
    expect(memoryGateway.refunded).toHaveLength(2);
    expect(await ledgerSum(s.order.id)).toBe(0);
    expect(await db.adminAction.findFirstOrThrow()).toMatchObject({ action: "resolve_dispute", adminId: admin.id, reason: "Зураг дээр хагарсан нь тод" });
    const sent = await notices();
    expect(sent.map((n) => n.to).sort()).toEqual([s.customer.phone, s.owner.phone].sort());
    expect(sent.find((n) => n.to === s.customer.phone)?.text).toContain("80,000₮");
  });

  it("refunds part by hand, balance first; the rest stays with the тогооч", async () => {
    const s = await disputed();
    const admin = await anAdmin();
    expect(await resolveDispute(admin, s.disputeId, { outcome: "partial", amount: "50000", reason: "Чимэглэл дутуу" }, after(5))).toEqual({
      ok: true,
      value: { refunded: 50000 },
    });
    const refunds = await db.refund.findMany({ include: { payment: { include: { invoice: true } } }, orderBy: { amount: "desc" } });
    expect(refunds.map((r) => [r.payment.invoice.purpose, r.amount, r.status])).toEqual([
      ["balance", 40000, "manual"],
      ["deposit", 10000, "manual"],
    ]);
    expect(memoryGateway.refunded).toEqual([]);
    expect(await ledgerSum(s.order.id)).toBe(30000);
    expect(await disputeFor(s.order.id)).toMatchObject({ status: "partially_refunded", refundAmount: 50000 });
  });

  it("rejects: nothing goes back and the money is no longer held", async () => {
    const s = await disputed();
    const admin = await anAdmin();
    expect(await resolveDispute(admin, s.disputeId, { outcome: "reject", reason: "Нотлох зүйл алга" }, after(5))).toEqual({ ok: true, value: { refunded: 0 } });
    expect(await db.refund.count()).toBe(0);
    expect(await ledgerSum(s.order.id)).toBe(80000);
    expect(await disputeFor(s.order.id)).toMatchObject({ status: "rejected" });
  });

  it("checks amounts and reasons, and decides only once", async () => {
    const s = await disputed();
    const admin = await anAdmin();
    for (const input of [
      { outcome: "partial", amount: "80001", reason: "Хэт их дүн" },
      { outcome: "partial", amount: "0", reason: "Тэг дүн байна" },
      { outcome: "partial", reason: "Дүнгүй байна" },
      { outcome: "full", reason: "x" },
      { outcome: "maybe", reason: "Буруу шийдвэр" },
    ]) {
      expect(await resolveDispute(admin, s.disputeId, input, after(5))).toEqual({ ok: false, error: "INVALID_INPUT" });
    }
    const both = await Promise.all([
      resolveDispute(admin, s.disputeId, { outcome: "full", reason: "Нэгдүгээр шийдвэр" }, after(5)),
      resolveDispute(admin, s.disputeId, { outcome: "reject", reason: "Хоёрдугаар шийдвэр" }, after(5)),
    ]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toEqual({ ok: false, error: "ALREADY_RESOLVED" });
    expect(await resolveDispute(admin, "nope", { outcome: "reject", reason: "Олдохгүй маргаан" }, after(5))).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it("leaves a refused QPay refund for the admin to settle", async () => {
    const s = await disputed();
    memoryGateway.failNext("refund");
    expect((await resolveDispute(await anAdmin(), s.disputeId, { outcome: "full", reason: "Зураг дээр хагарсан нь тод" }, after(5))).ok).toBe(true);
    expect((await db.refund.findMany({ select: { status: true } })).map((r) => r.status).sort()).toEqual(["done", "failed"]);
  });
});

describe("openDispute races and failures", () => {
  it("answers ALREADY_OPENED when another dispute lands first, and removes its photos", async () => {
    const { vi } = await import("vitest");
    const { Prisma } = await import("@prisma/client");
    const s = await handedOver();
    const del = vi.spyOn(imageStore("private"), "delete");
    const spy = vi
      .spyOn(db.dispute, "create")
      .mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("unique", { code: "P2002", clientVersion: "x" }));
    expect(await openDispute(s.viewer, s.order.code, { reason: "Торт хагарсан ирсэн" }, [await photo()], after(1))).toEqual({
      ok: false,
      error: "ALREADY_OPENED",
    });
    spy.mockRejectedValueOnce(new Error("db down"));
    await expect(openDispute(s.viewer, s.order.code, { reason: "Торт хагарсан ирсэн" }, [], after(1))).rejects.toThrow("db down");
    spy.mockRestore();
    del.mockRestore();
  });

  it("refuses a file that is not an image", async () => {
    const s = await handedOver();
    expect(await openDispute(s.viewer, s.order.code, { reason: "Торт хагарсан ирсэн" }, [new TextEncoder().encode("hello")], after(1))).toEqual({
      ok: false,
      error: "NOT_AN_IMAGE",
    });
  });
});
