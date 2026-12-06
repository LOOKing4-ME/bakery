import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { form, redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { submitReviewAction } = await import("./actions");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");
const { openBakery } = await import("../identity/bakery");

describe("submitReviewAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/orders/RVAC-2222" });
  });

  it("sends visitors to log in, saves for the customer and keeps what they typed on a refusal", async () => {
    const { user: owner } = await createUser();
    const b = await openBakery(owner.id, { name: "Үнэлгээ", slug: "act-rv", phone: "99112233" });
    if (!b.ok) throw new Error(b.error);
    const { user: customer } = await createUser();
    await db.order.create({
      data: { code: "RVAC-2222", bakeryId: b.value.id, customerId: customer.id, kind: "custom", status: "handed_over", eventDate: new Date(), fulfillment: "pickup" },
    });
    expect(await redirectOf(() => submitReviewAction({}, form({ code: "RVAC-2222", rating: "5" })))).toMatch(/^\/login/);

    const { token, expiresAt } = await createSession(customer.id);
    await setSessionCookie(token, expiresAt);
    expect(await submitReviewAction({}, form({ code: "RVAC-2222", rating: "5", comment: "Гоё" }))).toMatchObject({ saved: true });
    const bad = await submitReviewAction({}, form({ code: "RVAC-2222", rating: "9", comment: "үлдээ" }));
    expect(bad).toMatchObject({ error: expect.stringContaining("1–5 од"), values: { rating: "9", comment: "үлдээ" } });
    expect((await db.review.findFirstOrThrow()).rating).toBe(5);
  });
});
