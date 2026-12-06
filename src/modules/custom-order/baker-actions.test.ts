import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { ForbiddenSignal, form, redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { acceptProductsAction, declineOrderAction, sendQuoteAction } = await import("./baker-actions");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");
const { openBakery } = await import("../identity/bakery");

async function signIn(userId: string) {
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

async function bakery(slug: string) {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: slug, slug, phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  return { owner: user, bakeryId: r.value.id };
}

describe("baker order actions", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/dashboard/orders/ACTS-2222" });
  });

  async function setup() {
    const s = await bakery("act-quote");
    const { user: customer } = await createUser();
    await db.order.create({
      data: {
        code: "ACTS-2222",
        bakeryId: s.bakeryId,
        customerId: customer.id,
        kind: "custom",
        eventDate: new Date(Date.now() + 10 * 86_400_000),
        fulfillment: "pickup",
        estimate: { sizeName: "2 кг", base: 80000, lines: [], total: 80000 },
      },
    });
    return { ...s, customer };
  }

  it("sends anonymous visitors to log in", async () => {
    await setup();
    expect(await redirectOf(() => sendQuoteAction({}, form({ code: "ACTS-2222", cakePrice: "80000" })))).toMatch(/^\/login/);
    expect(await redirectOf(() => declineOrderAction({}, form({ code: "ACTS-2222", reason: "Амжихгүй нь" })))).toMatch(/^\/login/);
  });

  it("quotes with a formatted price and answers others' orders as not found", async () => {
    const s = await setup();
    await signIn(s.owner.id);
    expect(await sendQuoteAction({}, form({ code: "ACTS-2222", cakePrice: "85 000₮", note: "Нэмэлт цэцэг" }))).toMatchObject({ saved: true });
    expect((await db.order.findUniqueOrThrow({ where: { code: "ACTS-2222" }, include: { currentQuote: true } })).currentQuote?.cakePrice).toBe(85000);

    const other = await bakery("act-other");
    resetNext();
    await signIn(other.owner.id);
    expect(await declineOrderAction({}, form({ code: "ACTS-2222", reason: "Амжихгүй нь" }))).toMatchObject({ error: "Захиалга олдсонгүй." });

    resetNext();
    await signIn(s.customer.id);
    await expect(sendQuoteAction({}, form({ code: "ACTS-2222", cakePrice: "1" }))).rejects.toBeInstanceOf(ForbiddenSignal);
  });

  it("explains a missing note and declines with a reason", async () => {
    const s = await setup();
    await signIn(s.owner.id);
    expect((await sendQuoteAction({}, form({ code: "ACTS-2222", cakePrice: "90000" }))).error).toContain("тайлбар");
    expect(await declineOrderAction({}, form({ code: "ACTS-2222", reason: "Тэр өдөр дүүрсэн" }))).toMatchObject({ saved: true });
    expect((await db.order.findUniqueOrThrow({ where: { code: "ACTS-2222" } })).status).toBe("declined");
  });
});

describe("acceptProductsAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/dashboard/orders/PRDA-2222" });
  });

  it("takes a product order once; a custom order cannot be taken this way", async () => {
    const s = await bakery("act-products");
    const { user: customer } = await createUser();
    const base = { bakeryId: s.bakeryId, customerId: customer.id, eventDate: new Date(Date.now() + 5 * 86_400_000), fulfillment: "pickup" as const };
    await db.order.create({ data: { ...base, code: "PRDA-2222", kind: "products", items: { create: [{ name: "Эклер", unitPrice: 4000, qty: 5 }] } } });
    await db.order.create({ data: { ...base, code: "PRDB-2222", kind: "custom" } });
    await signIn(s.owner.id);

    expect(await acceptProductsAction({}, form({ code: "PRDA-2222" }))).toMatchObject({ saved: true });
    const saved = await db.order.findUniqueOrThrow({ where: { code: "PRDA-2222" }, include: { currentQuote: true } });
    expect(saved).toMatchObject({ status: "awaiting_deposit", currentQuote: { total: 20000, deposit: 10000 } });
    expect((await acceptProductsAction({}, form({ code: "PRDA-2222" }))).error).toContain("боломжгүй");
    expect((await acceptProductsAction({}, form({ code: "PRDB-2222" }))).error).toContain("боломжгүй");
    expect((await acceptProductsAction({}, form({ code: "NOPE-2222" }))).error).toBe("Захиалга олдсонгүй.");
  });
});
