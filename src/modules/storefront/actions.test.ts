import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { form, resetNext } from "../../../test/next-mock";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { pricingAction } = await import("./actions");
const { getPricingConfig } = await import("./pricing");
const { createSession } = await import("../identity/session");
const { setSessionCookie } = await import("../identity/session-cookie");
const { openBakery } = await import("../identity/bakery");

async function signedInBaker() {
  const { user } = await createUser();
  const r = await openBakery(user.id, { name: "Сайхан", slug: "act-shop", phone: "99112233" });
  if (!r.ok) throw new Error(r.error);
  const { token, expiresAt } = await createSession(user.id);
  await setSessionCookie(token, expiresAt);
  return r.value.id;
}

describe("pricingAction", () => {
  beforeEach(async () => {
    await resetDatabase();
    resetNext();
  });

  it("dispatches by op and reports errors in Mongolian", async () => {
    const bakeryId = await signedInBaker();
    expect(await pricingAction({}, form({ op: "addSize", name: "2 кг", servings: "", price: "80000" }))).toMatchObject({
      saved: true,
    });
    expect((await getPricingConfig(bakeryId)).sizes[0]).toMatchObject({ name: "2 кг", basePrice: 80000 });

    expect(await pricingAction({}, form({ op: "addGroup", name: "Чимэглэл", multi: "on" }))).toMatchObject({ saved: true });
    expect((await getPricingConfig(bakeryId)).groups[0].multi).toBe(true);

    expect((await pricingAction({}, form({ op: "addSize", name: "x", price: "-1" }))).error).toContain("Утгаа шалгана");
    expect((await pricingAction({}, form({ op: "deleteSize", id: "missing" }))).error).toContain("олдсонгүй");
  });

  it("refuses unknown ops, including prototype names", async () => {
    await signedInBaker();
    for (const op of ["drop", "toString", "constructor", "__proto__", ""]) {
      expect((await pricingAction({}, form({ op }))).error).toContain("Утгаа шалгана");
    }
  });
});
