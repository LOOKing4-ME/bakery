import sharp from "sharp";
import { expect, newClient, test } from "./fixtures";
import { completeProfile, login, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

const photo = (color: string) =>
  sharp({ create: { width: 400, height: 400, channels: 3, background: color } }).jpeg().toBuffer();

// SPEC-bakery-admin.md end to end: queue → approve → hide one portfolio photo → suspend → reopen.
test("an admin takes a new bakery from the queue through moderation and back", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const name = `Аялал ${Date.now().toString(36)}`;
  const owner = await registerUser(page);
  const slug = await openBakery(page, name);
  await completeProfile(page);

  // The owner posts two past cakes.
  await page.goto("/dashboard/storefront/portfolio");
  const add = page.getByRole("form", { name: "Зураг нэмэх" });
  const uploads = [
    ["#e76f51", "wedding", "Хуримын торт"],
    ["#2a9d8f", "birthday", "Төрсөн өдрийн торт"],
  ] as const;
  for (const [i, [color, event, caption]] of uploads.entries()) {
    await add.getByLabel("Зураг").setInputFiles({ name: "cake.jpg", mimeType: "image/jpeg", buffer: await photo(color) });
    await add.getByLabel("Арга хэмжээ").selectOption(event);
    await add.getByLabel("Тайлбар").fill(caption);
    await add.getByRole("button", { name: "Зураг нэмэх" }).click();
    // Wait for each upload to land before starting the next.
    await expect(page.getByTestId("portfolio-item")).toHaveCount(i + 1);
  }

  // Before approval the public page is 404.
  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  expect((await tab.goto(`/b/${slug}`))?.status()).toBe(404);

  // 1. Queue → detail → approve.
  const adminContext = await newClient(browser);
  const admin = await adminContext.newPage();
  await login(admin, "admin@test.example", "test-only-admin-password");
  await expect(admin).toHaveURL(/\/admin$/); // admins land on their dashboard
  await admin.goto("/admin/bakeries");
  await expect(admin.getByTestId("tab-review")).toHaveAttribute("aria-current", "page");
  await admin.getByTestId("admin-row").filter({ hasText: name }).click();
  await expect(admin).toHaveURL(`/admin/bakeries/${slug}`);
  await admin.getByRole("button", { name: "Батлах" }).click();
  await expect(admin.getByTestId("admin-status")).toHaveText("Нээлттэй");
  await expect.poll(async () => (await lastNotification(owner.e164)).text).toContain("нээгдлээ");

  await admin.goto("/admin/bakeries");
  await expect(admin.getByTestId("admin-row").filter({ hasText: name })).toHaveCount(0);

  expect((await tab.goto(`/b/${slug}`))?.status()).toBe(200);
  const cards = tab.getByRole("region", { name: "Өмнөх ажлууд" }).getByTestId("portfolio-card");
  await expect(cards).toHaveCount(2);
  const weddingSrc = await cards.filter({ hasText: "Хуримын торт" }).locator("img").getAttribute("src");
  expect(weddingSrc).toMatch(/^\/media\//);

  // 2. Hide the wedding photo: gone from the public page and /media, flagged for the owner.
  await admin.goto(`/admin/bakeries/${slug}`);
  const wedding = admin.getByTestId("admin-image").filter({ hasText: "Хуримын торт" });
  await wedding.getByRole("button", { name: "Нуух" }).click();
  await expect(wedding).toContainText("(нуусан)");

  await tab.reload();
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Төрсөн өдрийн торт");
  expect((await tab.request.get(weddingSrc!)).status()).toBe(404);
  await page.goto("/dashboard/storefront/portfolio");
  await expect(page.getByTestId("hidden-badge")).toHaveCount(1);

  // 3. Suspend: public 404, owner texted and sees the reason.
  const suspend = admin.getByRole("form", { name: "Түр хаах" });
  await suspend.getByLabel(/Түр хаах шалтгаан/).fill("Зургийн зохиогчийн эрх шалгаж байна");
  await suspend.getByRole("button", { name: "Түр хаах" }).click();
  await expect(admin.getByTestId("admin-status")).toHaveText("Түр хаагдсан");
  await expect.poll(async () => (await lastNotification(owner.e164)).text).toContain("зохиогчийн эрх");
  expect((await tab.goto(`/b/${slug}`))?.status()).toBe(404);
  await page.goto("/dashboard");
  await expect(page.getByTestId("suspended-banner")).toContainText("зохиогчийн эрх");

  // 4. Reopen: public again (the photo stays hidden), owner texted.
  await admin.getByRole("button", { name: "Дахин нээх" }).click();
  await expect(admin.getByTestId("admin-status")).toHaveText("Нээлттэй");
  await expect.poll(async () => (await lastNotification(owner.e164)).text).toContain("нээгдлээ");
  expect((await tab.goto(`/b/${slug}`))?.status()).toBe(200);
  await expect(cards).toHaveCount(1);
  await page.goto("/dashboard");
  await expect(page.getByTestId("suspended-banner")).toHaveCount(0);

  // History, newest first, every step under the admin's name.
  const history = admin.getByTestId("history-row");
  await expect(history).toHaveCount(4);
  await expect(history.nth(0)).toContainText("Дахин нээсэн");
  await expect(history.nth(1)).toContainText("Шалтгаан: Зургийн зохиогчийн эрх шалгаж байна");
  await expect(history.nth(2)).toContainText("Зураг нуусан");
  await expect(history.nth(3)).toContainText("Баталсан");
  for (const row of await history.all()) await expect(row).toContainText("admin@test.example");

  await visitor.close();
  await adminContext.close();
});
