import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { form, redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { openDisputeAction } = await import("./actions");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");
const { openBakery } = await import("../identity/bakery");

async function signIn(userId: string) {
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

describe("openDisputeAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/orders/DSAC-2222" });
  });

  it("sends visitors to log in, opens a dispute for the customer and keeps the reason on a refusal", async () => {
    const { user: owner } = await createUser();
    const b = await openBakery(owner.id, { name: "Маргаан", slug: "act-ds", phone: "99112233" });
    if (!b.ok) throw new Error(b.error);
    const { user: customer } = await createUser();
    await db.order.create({
      data: { code: "DSAC-2222", bakeryId: b.value.id, customerId: customer.id, kind: "custom", status: "handed_over", handedOverAt: new Date(), eventDate: new Date(), fulfillment: "pickup" },
    });
    expect(await redirectOf(() => openDisputeAction({}, form({ code: "DSAC-2222", reason: "Торт хагарсан ирсэн" })))).toMatch(/^\/login/);
    await signIn(customer.id);
    expect(await openDisputeAction({}, form({ code: "DSAC-2222", reason: "богино" }))).toMatchObject({ error: expect.stringContaining("тэмдэгтээр"), reason: "богино" });
    const many = form({ code: "DSAC-2222", reason: "Торт хагарсан ирсэн" });
    for (let i = 0; i < 4; i++) many.append("images", new File([new Uint8Array([1])], `p${i}.png`));
    expect((await openDisputeAction({}, many)).error).toContain("Зураг 3");
    const withEmpty = form({ code: "DSAC-2222", reason: "Торт хагарсан ирсэн" });
    withEmpty.append("images", new File([], "empty.png"));
    expect(await openDisputeAction({}, withEmpty)).toEqual({});
    expect(await db.dispute.count()).toBe(1);
  });
});
