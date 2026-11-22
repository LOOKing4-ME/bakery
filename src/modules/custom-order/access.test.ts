import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { canViewOrderImage, loadOrderFor, type Viewer } from "./access";
import { CODE_ALPHABET } from "./code";
import { listCustomerOrders } from "./queries";

// 10:00 on 18 Nov in Ulaanbaatar.
const NOW = new Date("2026-11-18T02:00:00Z");
const HOUR = 3_600_000;

let seq = 0;
async function bakery(slug: string) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: `Бэйкери ${slug}`, slug, phone: "99110000" });
  if (!r.ok) throw new Error(r.error);
  await db.bakery.update({ where: { id: r.value.id }, data: { status: "approved" } });
  return { owner: user, bakeryId: r.value.id, viewer: { id: user.id, bakeryId: r.value.id, roles: ["customer", "baker"] } as Viewer };
}

const asCustomer = (id: string): Viewer => ({ id, bakeryId: null, roles: ["customer"] });

async function order(bakeryId: string, customerId: string, data: Record<string, unknown> = {}) {
  seq += 1;
  return db.order.create({
    data: {
      code: `TEST-${CODE_ALPHABET[Math.floor(seq / 31) % 31]}${CODE_ALPHABET[seq % 31]}22`,
      bakeryId,
      customerId,
      kind: "custom",
      eventDate: new Date("2026-11-25T00:00:00Z"),
      fulfillment: "pickup",
      estimate: { sizeName: "2 кг", base: 80000, lines: [], total: 80000 },
      referenceKeys: [],
      createdAt: new Date(NOW.getTime() - (100 - seq) * HOUR),
      ...data,
    },
  });
}

describe("loadOrderFor", () => {
  beforeEach(resetDatabase);

  it("opens an order for its customer and its bakery owner only; everyone else gets null", async () => {
    const shop = await bakery("acc-shop");
    const other = await bakery("acc-other");
    const { user: customer } = await createUser();
    const { user: stranger } = await createUser();
    const o = await order(shop.bakeryId, customer.id);

    expect((await loadOrderFor(asCustomer(customer.id), o.code, NOW))?.as).toBe("customer");
    expect((await loadOrderFor(shop.viewer, o.code, NOW))?.as).toBe("baker");
    expect(await loadOrderFor(asCustomer(stranger.id), o.code, NOW)).toBeNull();
    expect(await loadOrderFor(other.viewer, o.code, NOW)).toBeNull(); // a different тогооч
    // Admins have no order pages in V1.
    expect(await loadOrderFor({ id: stranger.id, bakeryId: null, roles: ["customer", "admin"] }, o.code, NOW)).toBeNull();
  });

  it("accepts the code in any case and refuses things that are not codes", async () => {
    const shop = await bakery("acc-case");
    const { user: customer } = await createUser();
    const o = await order(shop.bakeryId, customer.id);
    expect((await loadOrderFor(asCustomer(customer.id), o.code.toLowerCase(), NOW))?.order.id).toBe(o.id);
    for (const code of ["", "nope", "ZZZZ-ZZZZ", "../x"]) {
      expect(await loadOrderFor(asCustomer(customer.id), code, NOW)).toBeNull();
    }
  });

  it("returns the bakery, history oldest first and the current quote", async () => {
    const shop = await bakery("acc-detail");
    const { user: customer } = await createUser();
    const o = await order(shop.bakeryId, customer.id, { status: "quoted" });
    await db.orderEvent.createMany({
      data: [
        { orderId: o.id, from: "requested", to: "quoted", actorId: shop.owner.id, at: new Date(NOW.getTime() - HOUR) },
        { orderId: o.id, from: null, to: "requested", actorId: customer.id, at: new Date(NOW.getTime() - 2 * HOUR) },
      ],
    });
    const q = await db.quote.create({
      data: { orderId: o.id, cakePrice: 90000, deliveryFee: 0, total: 90000, depositPercent: 50, deposit: 45000, note: "Том цэцэг" },
    });
    await db.order.update({ where: { id: o.id }, data: { currentQuoteId: q.id } });

    const r = await loadOrderFor(asCustomer(customer.id), o.code, NOW);
    expect(r?.order.bakery).toMatchObject({ name: "Бэйкери acc-detail", slug: "acc-detail" });
    expect(r?.order.events.map((e) => e.to)).toEqual(["requested", "quoted"]);
    expect(r?.order.currentQuote).toMatchObject({ total: 90000, deposit: 45000 });
  });

  it("expires an open order whose event day has passed (Ulaanbaatar time) when it is opened", async () => {
    const shop = await bakery("acc-past");
    const { user: customer } = await createUser();
    const past = await order(shop.bakeryId, customer.id, { eventDate: new Date("2026-11-17T00:00:00Z") });
    const today = await order(shop.bakeryId, customer.id, { eventDate: new Date("2026-11-18T00:00:00Z") });

    const r = await loadOrderFor(asCustomer(customer.id), past.code, NOW);
    expect(r?.order).toMatchObject({ status: "expired", closedAt: NOW });
    expect(r?.order.events.at(-1)).toMatchObject({ from: "requested", to: "expired", actorId: null });
    expect((await loadOrderFor(asCustomer(customer.id), today.code, NOW))?.order.status).toBe("requested");

    // Opening it again does not add a second event.
    await loadOrderFor(asCustomer(customer.id), past.code, NOW);
    expect(await db.orderEvent.count({ where: { orderId: past.id, to: "expired" } })).toBe(1);
  });

  it("expires an unpaid deposit exactly when its 24 hours run out", async () => {
    const shop = await bakery("acc-deposit");
    const { user: customer } = await createUser();
    const o = await order(shop.bakeryId, customer.id, { status: "awaiting_deposit", depositDueAt: NOW });
    const before = new Date(NOW.getTime() - 1);
    expect((await loadOrderFor(asCustomer(customer.id), o.code, before))?.order.status).toBe("awaiting_deposit");
    expect((await loadOrderFor(shop.viewer, o.code, NOW))?.order.status).toBe("expired");
  });

  it("leaves closed orders alone", async () => {
    const shop = await bakery("acc-closed");
    const { user: customer } = await createUser();
    const o = await order(shop.bakeryId, customer.id, { status: "declined", eventDate: new Date("2026-11-01T00:00:00Z") });
    expect((await loadOrderFor(asCustomer(customer.id), o.code, NOW))?.order.status).toBe("declined");
    expect(await db.orderEvent.count({ where: { orderId: o.id } })).toBe(0);
  });
});

describe("listCustomerOrders", () => {
  beforeEach(resetDatabase);

  it("lists only the customer's own orders, newest first, expiring the due ones", async () => {
    const shop = await bakery("list-shop");
    const { user: customer } = await createUser();
    const { user: someoneElse } = await createUser();
    const older = await order(shop.bakeryId, customer.id, { eventDate: new Date("2026-11-10T00:00:00Z") });
    await order(shop.bakeryId, someoneElse.id);
    const newer = await order(shop.bakeryId, customer.id);

    const rows = await listCustomerOrders(customer.id, NOW);
    expect(rows.map((r) => r.code)).toEqual([newer.code, older.code]);
    expect(rows[1]).toMatchObject({ status: "expired", bakeryName: "Бэйкери list-shop", total: 80000 });
    expect(rows[0]).toMatchObject({ status: "requested", kind: "custom" });
  });

  it("shows the current quote's total once there is one", async () => {
    const shop = await bakery("list-quote");
    const { user: customer } = await createUser();
    const o = await order(shop.bakeryId, customer.id, { status: "quoted" });
    const q = await db.quote.create({
      data: { orderId: o.id, cakePrice: 95000, deliveryFee: 10000, total: 105000, depositPercent: 50, deposit: 52500 },
    });
    await db.order.update({ where: { id: o.id }, data: { currentQuoteId: q.id } });
    expect((await listCustomerOrders(customer.id, NOW))[0].total).toBe(105000);
  });
});

describe("canViewOrderImage", () => {
  beforeEach(resetDatabase);

  it("lets the customer and the bakery owner see an order's photos, admins only once it is disputed; nobody else", async () => {
    const shop = await bakery("img-shop");
    const other = await bakery("img-other");
    const { user: customer } = await createUser();
    const { user: stranger } = await createUser();
    const key = "AbCdEfGhIjKlMnOpQrStUv.webp";
    const o = await order(shop.bakeryId, customer.id, { referenceKeys: [key] });
    const admin = { id: stranger.id, bakeryId: null, roles: ["customer", "admin"] } as Viewer;

    expect(await canViewOrderImage(asCustomer(customer.id), key)).toBe(true);
    expect(await canViewOrderImage(shop.viewer, key)).toBe(true);
    expect(await canViewOrderImage(admin, key)).toBe(false);
    await db.dispute.create({ data: { orderId: o.id, customerId: customer.id, reason: "Торт ирээгүй" } });
    expect(await canViewOrderImage(admin, key)).toBe(true);
    expect(await canViewOrderImage(asCustomer(stranger.id), key)).toBe(false);
    expect(await canViewOrderImage(other.viewer, key)).toBe(false);
    expect(await canViewOrderImage(null, key)).toBe(false);
  });

  it("covers chat photos too and refuses keys that belong to no order", async () => {
    const shop = await bakery("img-chat");
    const { user: customer } = await createUser();
    const o = await order(shop.bakeryId, customer.id);
    const key = "ChatChatChatChatChat01.webp";
    await db.orderMessage.create({ data: { orderId: o.id, senderId: customer.id, body: "Иймэрхүү", imageKeys: [key] } });

    expect(await canViewOrderImage(shop.viewer, key)).toBe(true);
    expect(await canViewOrderImage(asCustomer(customer.id), "NobodysNobodysNobody01.webp")).toBe(false);
    expect(await canViewOrderImage(asCustomer(customer.id), "../../.env")).toBe(false);
  });
});

describe("dispute photos", () => {
  beforeEach(resetDatabase);

  it("are private like the order's: the two participants and admins", async () => {
    const shop = await bakery("img-dispute");
    const { user: customer } = await createUser();
    const { user: stranger } = await createUser();
    const o = await order(shop.bakeryId, customer.id);
    const key = "DisputeDisputeDispute1.webp";
    await db.dispute.create({ data: { orderId: o.id, customerId: customer.id, reason: "Чанар муу", imageKeys: [key] } });
    expect(await canViewOrderImage(asCustomer(customer.id), key)).toBe(true);
    expect(await canViewOrderImage(shop.viewer, key)).toBe(true);
    expect(await canViewOrderImage({ id: stranger.id, bakeryId: null, roles: ["customer", "admin"] }, key)).toBe(true);
    expect(await canViewOrderImage(asCustomer(stranger.id), key)).toBe(false);
  });
});
