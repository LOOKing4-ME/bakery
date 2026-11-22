import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearNotices } from "../../../test/notices";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import type { Viewer } from "../custom-order/access";
import { openBakery } from "../identity/bakery";
import { memoryGateway } from "./gateway";
import { checkPayment, simulatePayment } from "./customer";
import { openInvoice } from "./invoices";

const NOW = new Date("2026-11-22T02:00:00Z");

async function setup() {
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: "Шалгах", slug: "chk-shop", phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  const { user: customer } = await createUser();
  const order = await db.order.create({
    data: {
      code: "CHKP-2345",
      bakeryId: b.value.id,
      customerId: customer.id,
      kind: "custom",
      status: "awaiting_deposit",
      eventDate: new Date("2026-11-28T00:00:00Z"),
      fulfillment: "pickup",
      depositDueAt: new Date("2026-11-23T02:00:00Z"),
    },
  });
  const quote = await db.quote.create({ data: { orderId: order.id, cakePrice: 80000, deliveryFee: 0, total: 80000, depositPercent: 50, deposit: 40000 } });
  await db.order.update({ where: { id: order.id }, data: { currentQuoteId: quote.id } });
  return {
    order,
    viewer: { id: customer.id, bakeryId: null, roles: ["customer"] } as Viewer,
    baker: { id: owner.id, bakeryId: b.value.id, roles: ["customer", "baker"] } as Viewer,
  };
}

beforeEach(async () => {
  await resetDatabase();
  memoryGateway.clear();
  await clearNotices();
});

describe("checkPayment", () => {
  it("checks the customer's invoice with the gateway", async () => {
    const s = await setup();
    expect(await checkPayment(s.viewer, s.order.code, "deposit", NOW)).toEqual({ ok: false, error: "NO_INVOICE" });
    const inv = await openInvoice(s.viewer, s.order.code, "deposit", NOW);
    if (!inv.ok) throw new Error(inv.error);
    expect(await checkPayment(s.viewer, s.order.code, "deposit", NOW)).toEqual({ ok: false, error: "NOT_PAID" });
    memoryGateway.markPaid((await db.invoice.findUniqueOrThrow({ where: { id: inv.value.id } })).qpayInvoiceId, NOW);
    expect(await checkPayment(s.viewer, s.order.code, "deposit", NOW)).toEqual({ ok: true, value: { outcome: "recorded" } });
  });

  it("is NOT_FOUND for the тогооч", async () => {
    const s = await setup();
    expect(await checkPayment(s.baker, s.order.code, "deposit", NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});

describe("simulatePayment", () => {
  it("pays and confirms the open invoice with the memory gateway", async () => {
    const s = await setup();
    expect(await simulatePayment(s.viewer, s.order.code, "deposit", NOW)).toEqual({ ok: false, error: "NO_INVOICE" });
    await openInvoice(s.viewer, s.order.code, "deposit", NOW);
    expect(await simulatePayment(s.baker, s.order.code, "deposit", NOW)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await simulatePayment(s.viewer, s.order.code, "deposit", NOW)).toEqual({ ok: true, value: { outcome: "recorded" } });
    expect((await db.order.findUniqueOrThrow({ where: { id: s.order.id } })).status).toBe("in_progress");
  });
});
