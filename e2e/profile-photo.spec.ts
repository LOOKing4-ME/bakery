import sharp from "sharp";
import { expect, newClient, test } from "./fixtures";
import { login, registerUser } from "./helpers";

const photo = () => sharp({ create: { width: 300, height: 300, channels: 3, background: "#2a9d8f" } }).jpeg().toBuffer();

test("a user sets, changes and removes their profile photo", async ({ page }, info) => {
  await registerUser(page, { name: "Сараа" });
  await page.goto("/profile");
  await expect(page.getByTestId("avatar-image")).toHaveCount(0);

  await page.getByLabel("Профайлын зураг солих").setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: await photo() });
  const img = page.getByTestId("avatar-image");
  await expect(img).toHaveJSProperty("complete", true);
  expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  const first = await img.getAttribute("src");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: info.outputPath("profile-photo.png") });

  await page.getByLabel("Профайлын зураг солих").setInputFiles({ name: "me2.jpg", mimeType: "image/jpeg", buffer: await photo() });
  await expect(img).not.toHaveAttribute("src", first!);
  expect((await page.request.get(first!)).status()).toBe(404); // the old file is gone

  await page.getByLabel("Профайлын зураг солих").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not an image") });
  await expect(page.getByText("Зөвхөн JPG, PNG эсвэл WebP зураг оруулна уу.")).toBeVisible();

  await page.getByRole("button", { name: "Устгах" }).click();
  await expect(page.getByTestId("avatar-image")).toHaveCount(0);
});

test("the admin can log out, on a phone and on a computer", async ({ browser }, info) => {
  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
    const client = await newClient(browser);
    const admin = await client.newPage();
    await admin.setViewportSize(viewport);
    await login(admin, "admin@test.example", "test-only-admin-password");
    await expect(admin).toHaveURL("/admin");
    await admin.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await admin.screenshot({ path: info.outputPath(`admin-${viewport.width}.png`) });
    await admin.locator("[data-testid=logout-start]:visible").click();
    await admin.getByRole("button", { name: "Тийм, гарах" }).click();
    await expect(admin).toHaveURL("/");
    await admin.goto("/admin");
    await expect(admin).toHaveURL(/\/login/);
    await client.close();
  }
});
