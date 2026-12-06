import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { form, redirectOf, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { postMessageAction } = await import("./chat-actions");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");
const { openBakery } = await import("../identity/bakery");

async function signIn(userId: string) {
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
}

describe("postMessageAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext({ "x-pathname": "/orders/CHAC-2222" });
  });

  async function setup() {
    const { user: owner } = await createUser();
    const b = await openBakery(owner.id, { name: "Чат", slug: "act-chat", phone: "99112233" });
    if (!b.ok) throw new Error(b.error);
    const { user: customer } = await createUser();
    await db.order.create({
      data: {
        code: "CHAC-2222",
        bakeryId: b.value.id,
        customerId: customer.id,
        kind: "custom",
        eventDate: new Date(Date.now() + 10 * 86_400_000),
        fulfillment: "pickup",
      },
    });
    return { owner, customer };
  }

  it("sends anonymous visitors to log in", async () => {
    await setup();
    expect(await redirectOf(() => postMessageAction({}, form({ code: "CHAC-2222", body: "сайн уу" })))).toMatch(/^\/login/);
  });

  it("posts for a participant, ignoring empty file inputs, and explains refusals", async () => {
    const s = await setup();
    await signIn(s.customer.id);
    const f = form({ code: "CHAC-2222", body: "Ягаан өнгөтэй болох уу?" });
    f.append("images", new File([], "empty.png"));
    expect(await postMessageAction({}, f)).toMatchObject({ sent: true });
    expect(await db.orderMessage.count()).toBe(1);

    expect((await postMessageAction({}, form({ code: "CHAC-2222", body: "  " }))).error).toContain("Мессеж эсвэл зураг");
    const many = form({ code: "CHAC-2222", body: "зураг" });
    for (let i = 0; i < 4; i++) many.append("images", new File([new Uint8Array([1])], `${i}.png`));
    expect((await postMessageAction({}, many)).error).toContain("3 хүртэл");
    expect((await postMessageAction({}, form({ body: "кодгүй" }))).error).toBe("Захиалга олдсонгүй.");

    const { user: stranger } = await createUser();
    resetNext();
    await signIn(stranger.id);
    expect((await postMessageAction({}, form({ code: "CHAC-2222", body: "би хэн бэ" }))).error).toBe("Захиалга олдсонгүй.");
    expect(await db.orderMessage.count()).toBe(1);
  });
});
