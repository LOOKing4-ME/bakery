import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { notices } from "../test/notices";
import { openBakery } from "@/modules/identity/bakery";
import { saveBakeryProfile } from "@/modules/identity/bakery-profile";
import { resetDatabase } from "../test/db";
import { createUser } from "../test/factories";
import { runCli } from "./cli-core";

function fakeIO(answer = false) {
  const lines: string[] = [];
  const asked: string[] = [];
  return {
    lines,
    asked,
    io: {
      print: (l: string) => lines.push(l),
      confirm: async (q: string) => {
        asked.push(q);
        return answer;
      },
    },
  };
}

async function pendingBakery(slug = "sweet-shop") {
  const { user } = await createUser();
  await openBakery(user.id, { name: "Сайхан", slug, phone: "99112233" });
  await saveBakeryProfile(user.id, {
    address: "БЗД, 26-р хороо",
    legalType: "individual",
    registerNo: "УБ12345678",
    bank: "khan",
    accountNumber: "5012345678",
    accountHolder: "Бат Болд",
  });
  return slug;
}

describe("admin CLI", () => {
  beforeEach(resetDatabase);

  it("prints usage for unknown commands", async () => {
    const { io, lines } = fakeIO();
    expect(await runCli([], io)).toBe(2);
    expect(await runCli(["bakery:delete", "x"], io)).toBe(2);
    expect(lines.join("\n")).toContain("Хэрэглээ");
  });

  it("reviews a bakery with the account masked", async () => {
    const slug = await pendingBakery();
    const { io, lines } = fakeIO();
    expect(await runCli(["bakery:review", slug], io)).toBe(0);
    const out = lines.join("\n");
    expect(out).toContain("УБ12345678");
    expect(out).toContain("Хаан банк");
    expect(out).toContain("•••• 5678");
    expect(out).not.toContain("5012345678");
  });

  it("approves only after confirmation", async () => {
    const slug = await pendingBakery();

    const no = fakeIO(false);
    expect(await runCli(["bakery:approve", slug], no.io)).toBe(1);
    expect(no.asked).toHaveLength(1);
    expect((await db.bakery.findUniqueOrThrow({ where: { slug } })).status).toBe("pending");

    const yes = fakeIO(true);
    expect(await runCli(["bakery:approve", slug], yes.io)).toBe(0);
    expect(await db.bakery.findUniqueOrThrow({ where: { slug } })).toMatchObject({
      status: "approved",
      bankVerified: true,
    });
    // The owner is told the shop is open.
    expect((await notices()).at(-1)?.text).toContain("нээгдлээ");
    expect(yes.lines).toContain("Эзэнд мэдэгдэл илгээлээ.");
  });

  it("--yes skips the question", async () => {
    const slug = await pendingBakery();
    const { io, asked } = fakeIO(false);
    expect(await runCli(["bakery:approve", slug, "--yes"], io)).toBe(0);
    expect(asked).toHaveLength(0);
  });

  it("explains refusals", async () => {
    const { user } = await createUser();
    await openBakery(user.id, { name: "Ноорог", slug: "draft-shop", phone: "99112233" });
    const { io, lines } = fakeIO(true);
    expect(await runCli(["bakery:approve", "draft-shop"], io)).toBe(1);
    expect(lines.at(-1)).toContain("бүрэн бөглөгдөөгүй");
    expect(await runCli(["bakery:review", "missing"], io)).toBe(1);
    expect(lines.at(-1)).toContain("олдсонгүй");
  });
});

describe("admin:add / admin:remove", () => {
  beforeEach(resetDatabase);

  it("grants and revokes admin, but keeps the last one", async () => {
    await createUser({ email: "root@example.mn", name: "Root" });
    await createUser({ phone: "+97699001100", email: null, name: "Туяа" });
    const { io, lines } = fakeIO();

    expect(await runCli(["admin:add", "root@example.mn"], io)).toBe(0);
    expect(await runCli(["admin:add", "9900 1100"], io)).toBe(0);
    expect(lines.at(-1)).toBe("Туяа: админ боллоо.");
    expect(await runCli(["admin:add", "9900 1100"], io)).toBe(0);
    expect(lines.at(-1)).toContain("аль хэдийн админ");

    expect(await runCli(["admin:remove", "root@example.mn"], io)).toBe(0);
    expect(await runCli(["admin:remove", "+97699001100"], io)).toBe(1);
    expect(lines.at(-1)).toContain("сүүлийн админ");
    expect(await db.user.count({ where: { isAdmin: true } })).toBe(1);

    expect(await runCli(["admin:add", "nobody@example.mn"], io)).toBe(1);
    expect(lines.at(-1)).toContain("олдсонгүй");
    expect(await runCli(["admin:add", "hello"], io)).toBe(1);
    expect(await runCli(["admin:add"], io)).toBe(2);
    expect(lines.at(-1)).toContain("admin:add");
  });
});
