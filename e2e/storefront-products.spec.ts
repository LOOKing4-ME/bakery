import sharp from "sharp";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

const photo = (color: string) =>
  sharp({ create: { width: 300, height: 300, channels: 3, background: color } }).png().toBuffer();

test("an owner lists ready-made products; only available ones are public", async ({ page, browser }) => {
  await registerUser(page);
  const slug = await openBakery(page, "Бүтээгдэхүүний Бялуу");
  await completeProfile(page);

  await page.goto("/dashboard/storefront");
  await page.getByRole("link", { name: "Бүтээгдэхүүн", exact: true }).click();
  await expect(page).toHaveURL("/dashboard/storefront/products");

  const add = page.getByRole("form", { name: "Бүтээгдэхүүн нэмэх" });
  await add.getByLabel("Нэр").fill("Капкейк (6 ш)");
  await add.getByLabel("Тайлбар").fill("Ваниль, шоколад холимог");
  await add.getByLabel("Үнэ ₮").fill("24000");
  await add.getByLabel("Бэлтгэх хугацаа (хоног)").fill("1");
  await add.getByLabel("Зураг (4 хүртэл)").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: await photo("#f4a261") },
    { name: "b.png", mimeType: "image/png", buffer: await photo("#e76f51") },
  ]);
  await add.getByRole("button", { name: "Бүтээгдэхүүн нэмэх" }).click();
  const items = page.getByTestId("product-item");
  await expect(items).toHaveCount(1);
  await expect(items.first().getByRole("button", { name: "Зураг устгах" })).toHaveCount(2);

  await add.getByLabel("Нэр").fill("Хар талх");
  await add.getByLabel("Үнэ ₮").fill("5500");
  await add.getByRole("button", { name: "Бүтээгдэхүүн нэмэх" }).click();
  await expect(items).toHaveCount(2);

  // Remove one image, then mark the bread unavailable.
  await items.first().getByRole("button", { name: "Зураг устгах" }).first().click();
  await expect(items.first().getByRole("button", { name: "Зураг устгах" })).toHaveCount(1);
  const bread = page.getByRole("form", { name: "Бүтээгдэхүүн Хар талх" });
  await bread.getByLabel("Захиалах боломжтой").uncheck();
  await bread.getByRole("button", { name: "Хадгалах" }).click();
  await expect(bread.getByTestId("saved")).toBeVisible();

  approveBakery(slug);
  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  await tab.goto(`/b/${slug}`);
  const section = tab.getByRole("region", { name: "Бэлэн бүтээгдэхүүн" });
  await expect(section.getByTestId("product-card")).toHaveCount(1);
  await expect(section).toContainText("Капкейк (6 ш)");
  await expect(section).toContainText("24,000₮");
  await expect(section).toContainText("1 хоногийн өмнө захиална");
  await expect(section).not.toContainText("Хар талх");

  // Making it available again shows it.
  await bread.getByLabel("Захиалах боломжтой").check();
  await bread.getByRole("button", { name: "Хадгалах" }).click();
  await expect(bread.getByTestId("saved")).toBeVisible();
  await tab.reload();
  await expect(section.getByTestId("product-card")).toHaveCount(2);
  await expect(section).toContainText("Өдөртөө бэлэн");

  await tab.setViewportSize({ width: 375, height: 812 });
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // Deleting a product removes it everywhere.
  await items.last().getByRole("button", { name: "Бүтээгдэхүүн устгах" }).click();
  await expect(items).toHaveCount(1);
  await tab.reload();
  await expect(section.getByTestId("product-card")).toHaveCount(1);
  await visitor.close();
});
