import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { ADMIN_ORDERS_PER_PAGE, listOrdersForAdmin, orderForAdmin } from "./orders";

const NOW = new Date("2026-11-23T02:00:00Z");

async function shop(slug: string) {
  const { user: owner } = await createUser();
  const b = await openBakery(owner.id, { name: `Захиалга ${slug}`, slug, phone: "99110000" });
  if (!b.ok) throw new Error(b.error);
  return b.value.id;
}

beforeEach(resetDatabase);

describe("listOrdersForAdmin", () => {
  it("finds an order by its code however it is typed, and filters by status", async () => {
    const bakeryId = await shop("ao-shop");
    const { user: customer } = await createUser();
    const make = (code: string, status: "requested" | "handed_over", at: number) =>
      db.order.create({
        data: { code, bakeryId, customerId: customer.id, kind: "custom", status, eventDate: NOW, fulfillment: "pickup", createdAt: new Date(NOW.getTime() + at) },
      });
    await make("AAAA-2222", "requested", 0);
    await make("BBBB-3333", "handed_over", 1000);

    expect((await listOrdersForAdmin({})).items.map((o) => o.code)).toEqual(["BBBB-3333", "AAAA-2222"]);
    expect((await listOrdersForAdmin({ q: " aaaa2222 " })).items.map((o) => o.code)).toEqual(["AAAA-2222"]);
    expect((await listOrdersForAdmin({ q: "nope" })).items).toEqual([]);
    expect((await listOrdersForAdmin({ status: "handed_over" })).items.map((o) => o.code)).toEqual(["BBBB-3333"]);
    expect((await listOrdersForAdmin({ status: "toString" })).items).toHaveLength(2);
    expect((await listOrdersForAdmin({})).items[0]).toMatchObject({ bakery: "Захиалга ao-shop", disputed: false });
    // The board shows who ordered and how much: the estimate until a quote exists.
    await db.order.update({ where: { code: "AAAA-2222" }, data: { estimate: { total: 95000 } } });
    expect((await listOrdersForAdmin({ q: "AAAA-2222" })).items[0]).toMatchObject({ customer: customer.name, total: 95000 });
    expect((await listOrdersForAdmin({ q: "BBBB-3333" })).items[0].total).toBe(0);
  });

  it("pages by 50", async () => {
    const bakeryId = await shop("ao-many");
    const { user: customer } = await createUser();
    await db.order.createMany({
      data: Array.from({ length: ADMIN_ORDERS_PER_PAGE + 3 }, (_, i) => ({
        code: `PG${String(i).padStart(2, "0")}-2222`,
        bakeryId,
        customerId: customer.id,
        kind: "custom" as const,
        eventDate: NOW,
        fulfillment: "pickup" as const,
      })),
    });
    expect(ADMIN_ORDERS_PER_PAGE).toBe(50);
    expect(await listOrdersForAdmin({ page: 2 })).toMatchObject({ page: 2, pages: 2, items: expect.any(Array) });
    expect((await listOrdersForAdmin({ page: 2 })).items).toHaveLength(3);
  });
});

describe("orderForAdmin", () => {
  it("shows status, history, money and the dispute, but not the chat", async () => {
    const bakeryId = await shop("ao-detail");
    const { user: customer } = await createUser({ name: "Сараа Батболд" });
    const o = await db.order.create({
      data: { code: "DTKS-2222", bakeryId, customerId: customer.id, kind: "custom", status: "handed_over", eventDate: NOW, fulfillment: "pickup" },
    });
    await db.orderEvent.create({ data: { orderId: o.id, from: "ready", to: "handed_over", at: NOW } });
    await db.orderMessage.create({ data: { orderId: o.id, senderId: customer.id, body: "нууц мессеж", imageKeys: [] } });
    await db.ledgerEntry.create({ data: { bakeryId, orderId: o.id, type: "deposit", amount: 40000 } });
    const invoice = await db.invoice.create({ data: { orderId: o.id, purpose: "deposit", amount: 40000, qpayInvoiceId: "q-dtks", expiresAt: NOW, status: "paid" } });
    const payment = await db.payment.create({ data: { invoiceId: invoice.id, qpayPaymentId: "p-dtks", amount: 40000, paidAt: NOW } });
    await db.refund.create({ data: { paymentId: payment.id, amount: 10000, reason: "Маргаан", status: "done", bankRef: "TX-9" } });
    await db.dispute.create({ data: { orderId: o.id, customerId: customer.id, reason: "Торт хагарсан ирсэн" } });

    const view = await orderForAdmin("dtks-2222");
    expect(view).toMatchObject({
      code: "DTKS-2222",
      status: "handed_over",
      customerName: "Сараа Батболд",
      events: [{ from: "ready", to: "handed_over" }],
      ledger: [{ type: "deposit", amount: 40000 }],
      payments: [{ purpose: "deposit", amount: 40000, late: false, refunds: [{ amount: 10000, status: "done", bankRef: "TX-9" }] }],
      dispute: { status: "open" },
    });
    expect(JSON.stringify(view)).not.toContain("нууц мессеж");
    expect(await orderForAdmin("NOPE-2222")).toBeNull();
    expect(await orderForAdmin("garbage")).toBeNull();
  });
});
