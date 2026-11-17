import sharp from "sharp";
import { expect, test } from "./fixtures";
import { openBakery, registerUser } from "./helpers";

const png = () => sharp({ create: { width: 300, height: 120, channels: 3, background: "#d4a373" } }).png().toBuffer();

test("an owner sets the introduction, logo and cover", async ({ page }) => {
  await registerUser(page);
  await openBakery(page);
  await page.getByRole("link", { name: "Тохируулах" }).click();
  await expect(page).toHaveURL("/dashboard/storefront");

  // Logo upload: processed and shown from /media.
  const logo = page.getByTestId("logo-section");
  await logo.getByLabel("Лого файл").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: await png() });
  await logo.getByRole("button", { name: "Оруулах" }).click();
  await expect(logo.getByTestId("logo-preview")).toHaveAttribute("src", /^\/media\/[A-Za-z0-9_-]{22}\.webp$/);
  const src = await logo.getByTestId("logo-preview").getAttribute("src");
  const res = await page.request.get(src!);
  expect(res.headers()["content-type"]).toBe("image/webp");

  // A file that only pretends to be an image is refused.
  const cover = page.getByTestId("cover-section");
  await cover
    .getByLabel("Нүүр зураг файл")
    .setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from("<svg onload=alert(1)>") });
  await cover.getByRole("button", { name: "Оруулах" }).click();
  await expect(cover.getByTestId("form-error")).toContainText("Зөвхөн JPG, PNG эсвэл WebP");

  // Introduction.
  await page.getByLabel("Бидний тухай").fill("10 жилийн туршлагатай гар хийцийн торт.");
  await page.getByLabel("Ажлын цаг").fill("Да–Ба 10:00–19:00");
  await page.getByLabel("Дүүрэг").selectOption("khan_uul");
  await page.getByLabel("Хурим").check();
  await page.getByLabel("Төрсөн өдөр").check();
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("intro-saved")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Бидний тухай")).toHaveValue("10 жилийн туршлагатай гар хийцийн торт.");
  await expect(page.getByLabel("Дүүрэг")).toHaveValue("khan_uul");
  await expect(page.getByLabel("Хурим")).toBeChecked();
  await expect(page.getByLabel("Корпорат")).not.toBeChecked();

  // Phone width: nothing overflows sideways.
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Removing the logo.
  await logo.getByRole("button", { name: "Устгах" }).click();
  await expect(logo.getByText("Зураггүй")).toBeVisible();
  expect((await page.request.get(src!)).status()).toBe(404);
});

test("customers cannot open the storefront settings", async ({ page }) => {
  await registerUser(page);
  expect((await page.goto("/dashboard/storefront"))?.status()).toBe(403);
});
