import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { openBakery } from "../identity/bakery";
import { saveIntro } from "./profile";
import { PUBLIC_BAKERY_SELECT, getBakeryForViewer, getPublicBakery } from "./public";

async function bakery(status: "draft" | "pending" | "approved" | "suspended" = "approved") {
  const { user } = await createUser({ phone: "+97699001122" });
  const r = await openBakery(user.id, { name: "Сайхан Бялуу", slug: "saikhan", phone: "88001122" });
  if (!r.ok) throw new Error(r.error);
  await db.bakery.update({
    where: { id: r.value.id },
    data: { status, address: "ХУД, 3-р хороо", registerNo: "УБ12345678", accountLast4: "5678", accountHolder: "Бат" },
  });
  return r.value.id;
}

describe("public bakery data", () => {
  beforeEach(resetDatabase);

  it("selects only public Bakery columns", () => {
    const allowed = ["id", "slug", "name", "phone", "address", "status"];
    expect(Object.keys(PUBLIC_BAKERY_SELECT).sort()).toEqual(allowed.sort());
    const privateColumns = Object.values(Prisma.BakeryScalarFieldEnum).filter((c) => !allowed.includes(c));
    expect(privateColumns).toEqual(
      expect.arrayContaining(["registerNo", "accountNoEnc", "accountLast4", "accountHolder", "ownerId", "bank"]),
    );
  });

  it("returns an approved bakery with its storefront, and nothing private", async () => {
    const id = await bakery("approved");
    await saveIntro(id, { about: "Гар хийц", hours: "", district: "khan_uul", eventTypes: ["wedding"] });
    const b = await getPublicBakery("SAIKHAN");
    expect(b).toMatchObject({ slug: "saikhan", name: "Сайхан Бялуу", phone: "+97688001122" });
    expect(b?.storefront).toMatchObject({ about: "Гар хийц", district: "khan_uul", eventTypes: ["wedding"] });
    const json = JSON.stringify(b);
    for (const secret of ["УБ12345678", "5678", "Бат\"", "+97699001122"]) expect(json).not.toContain(secret);
  });

  it.each(["draft", "pending", "suspended"] as const)("hides a %s bakery from the public", async (status) => {
    await bakery(status);
    expect(await getPublicBakery("saikhan")).toBeNull();
    expect(await getBakeryForViewer("saikhan", null)).toBeNull();
    expect(await getBakeryForViewer("saikhan", { bakeryId: "someone-else" })).toBeNull();
  });

  it("shows the owner their own unapproved bakery as a preview", async () => {
    const id = await bakery("pending");
    expect(await getBakeryForViewer("saikhan", { bakeryId: id })).toMatchObject({ preview: "owner", bakery: { id } });
    expect(await getBakeryForViewer("saikhan", { bakeryId: null, isAdmin: true })).toMatchObject({ preview: "admin" });
  });

  it("is not a preview once approved", async () => {
    const id = await bakery("approved");
    expect(await getBakeryForViewer("saikhan", { bakeryId: id })).toMatchObject({ preview: null });
    expect(await getBakeryForViewer("saikhan", null)).toMatchObject({ preview: null });
  });

  it("is null for an unknown slug", async () => {
    expect(await getBakeryForViewer("nope", null)).toBeNull();
  });
});
