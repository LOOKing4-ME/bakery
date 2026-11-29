import sharp from "sharp";
import { expect, newClient, test } from "./fixtures";
import { completeProfile, login, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

test("the admin reviews, approves, hides an image, suspends and reopens a bakery", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const name = `Дэлгэрэнгүй ${Date.now().toString(36)}`;
  const owner = await registerUser(page);
  const slug = await openBakery(page, name);
  await completeProfile(page, "Номин Бат");

  // The owner uploads a logo.
  await page.goto("/dashboard/storefront");
  const logo = page.getByTestId("logo-section");
  await logo.getByLabel("Лого файл").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: await sharp({ create: { width: 200, height: 200, channels: 3, background: "#e76f51" } }).png().toBuffer(),
  });
  await logo.getByRole("button", { name: "Оруулах" }).click();
  const logoSrc = await logo.getByTestId("logo-preview").getAttribute("src");
  expect(logoSrc).toMatch(/^\/media\//);

  const adminContext = await newClient(browser);
  const admin = await adminContext.newPage();
  await login(admin, "admin@test.example", "test-only-admin-password");
  await expect(admin).toHaveURL(/\/admin$/); // admins land on their dashboard
  await admin.goto("/admin/bakeries");
  await admin.getByTestId("admin-row").filter({ hasText: name }).click();
  await expect(admin).toHaveURL(`/admin/bakeries/${slug}`);

  // Review details: masked account, holder to compare.
  const check = admin.getByRole("region", { name: "Шалгах мэдээлэл" });
  await expect(check).toContainText("•••• 5678");
  await expect(check).toContainText("Номин Бат");
  await expect(check).not.toContainText("5012345678");

  // Approve → open, owner texted.
  await admin.getByRole("button", { name: "Батлах" }).click();
  // The approve form disappears once approved, so the outcome shows in the badge and the history.
  await expect(admin.getByTestId("history-row").first()).toContainText("Баталсан");
  await expect(admin.getByTestId("admin-status")).toHaveText("Нээлттэй");
  await expect.poll(async () => (await lastNotification(owner.e164)).text).toContain("нээгдлээ");

  // Hide the logo: gone from /media for everyone but the admin route.
  const image = admin.getByTestId("admin-image").first();
  await image.getByRole("button", { name: "Нуух" }).click();
  await expect(image).toContainText("(нуусан)");
  expect((await admin.request.get(logoSrc!)).status()).toBe(404);
  expect((await admin.request.get(logoSrc!.replace("/media/", "/admin/media/"))).status()).toBe(200);
  expect((await page.request.get(logoSrc!.replace("/media/", "/admin/media/"))).status()).toBe(404); // owner is not admin
  await page.goto("/dashboard/storefront");
  await expect(page.getByTestId("logo-hidden")).toHaveText("Админ нуусан");

  // Suspend: reason required, public 404, owner sees why and gets an SMS.
  const suspend = admin.getByRole("form", { name: "Түр хаах" });
  await suspend.getByLabel(/Түр хаах шалтгаан/).fill("Лого зохисгүй");
  await suspend.getByRole("button", { name: "Түр хаах" }).click();
  await expect(admin.getByTestId("admin-status")).toHaveText("Түр хаагдсан");
  await expect(admin.getByTestId("admin-suspended-reason")).toContainText("Лого зохисгүй");
  await expect.poll(async () => (await lastNotification(owner.e164)).text).toContain("Шалтгаан: Лого зохисгүй");

  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  expect((await tab.goto(`/b/${slug}`))?.status()).toBe(404);
  await page.goto("/dashboard");
  await expect(page.getByTestId("suspended-banner")).toContainText("Лого зохисгүй");

  // The admin can still look at the shop.
  await admin.goto(`/b/${slug}`);
  await expect(admin.getByTestId("preview-banner")).toContainText("Админ харж байна");

  // Reopen.
  await admin.goto(`/admin/bakeries/${slug}`);
  await admin.getByRole("button", { name: "Дахин нээх" }).click();
  await expect(admin.getByTestId("admin-status")).toHaveText("Нээлттэй");
  expect((await tab.goto(`/b/${slug}`))?.status()).toBe(200);

  // History, newest first.
  await expect(admin.getByTestId("history-row")).toHaveCount(4);
  await expect(admin.getByTestId("history-row").first()).toContainText("Дахин нээсэн");
  await expect(admin.getByTestId("history-row").nth(1)).toContainText("Шалтгаан: Лого зохисгүй");
  await expect(admin.getByTestId("history-row").last()).toContainText("Баталсан");

  await admin.setViewportSize({ width: 375, height: 812 });
  expect(await admin.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await visitor.close();
  await adminContext.close();
});

test("customers and owners cannot open admin pages", async ({ page }) => {
  await registerUser(page);
  const slug = await openBakery(page);
  expect((await page.goto(`/admin/bakeries/${slug}`))?.status()).toBe(403);
});
