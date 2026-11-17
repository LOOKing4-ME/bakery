import sharp from "sharp";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

const photo = (color: string) =>
  sharp({ create: { width: 400, height: 400, channels: 3, background: color } }).jpeg().toBuffer();

test("an owner uploads past work and visitors filter it by event", async ({ page, browser }) => {
  await registerUser(page);
  const slug = await openBakery(page, "Портфолио Бялуу");
  await completeProfile(page);

  await page.goto("/dashboard/storefront");
  await page.getByRole("link", { name: "Зураг оруулах" }).click();
  await expect(page).toHaveURL("/dashboard/storefront/portfolio");

  const add = page.getByRole("form", { name: "Зураг нэмэх" });
  const upload = async (color: string, event: string, caption: string, extra: { size?: string; price?: string } = {}) => {
    await add.getByLabel("Зураг").setInputFiles({ name: "cake.jpg", mimeType: "image/jpeg", buffer: await photo(color) });
    await add.getByLabel("Арга хэмжээ").selectOption(event);
    await add.getByLabel("Тайлбар").fill(caption);
    if (extra.size) await add.getByLabel("Хэмжээ (заавал биш)").fill(extra.size);
    if (extra.price) await add.getByLabel("Ойролцоо үнэ ₮ (заавал биш)").fill(extra.price);
    await add.getByRole("button", { name: "Зураг нэмэх" }).click();
  };

  await upload("#e76f51", "wedding", "Цагаан хуримын торт", { size: "3 давхар", price: "350000" });
  await expect(page.getByTestId("portfolio-item")).toHaveCount(1);
  await upload("#2a9d8f", "birthday", "Хүүхдийн төрсөн өдөр");
  await expect(page.getByTestId("portfolio-item")).toHaveCount(2);
  // The form is empty again after an upload.
  await expect(add.getByLabel("Тайлбар")).toHaveValue("");

  // Edit: the birthday photo was really a kids' party.
  const birthday = page.getByTestId("portfolio-item").first();
  await birthday.getByLabel("Арга хэмжээ").selectOption("kids");
  await birthday.getByRole("button", { name: "Хадгалах" }).click();
  await expect(birthday.getByTestId("saved")).toBeVisible();

  approveBakery(slug);

  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  await tab.goto(`/b/${slug}`);
  const portfolio = tab.getByRole("region", { name: "Өмнөх ажлууд" });
  await expect(portfolio.getByTestId("portfolio-card")).toHaveCount(2);
  await expect(portfolio).toContainText("3 давхар · ~350,000₮");

  await portfolio.getByRole("link", { name: "Хурим" }).click();
  await expect(tab).toHaveURL(new RegExp(`/b/${slug}\\?event=wedding`));
  await expect(portfolio.getByTestId("portfolio-card")).toHaveCount(1);
  await expect(portfolio).toContainText("Цагаан хуримын торт");

  await portfolio.getByRole("link", { name: "Хүүхдийн баяр" }).click();
  await expect(portfolio.getByTestId("portfolio-card")).toHaveCount(1);
  await expect(portfolio).toContainText("Хүүхдийн төрсөн өдөр");

  await portfolio.getByRole("link", { name: "Бүгд" }).click();
  await expect(portfolio.getByTestId("portfolio-card")).toHaveCount(2);

  // Junk filter values are ignored, not errors.
  for (const junk of ["toString", "constructor", "funeral"]) {
    expect((await tab.goto(`/b/${slug}?event=${junk}`))?.status()).toBe(200);
    await expect(portfolio.getByTestId("portfolio-card")).toHaveCount(2);
  }

  await tab.setViewportSize({ width: 375, height: 812 });
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // Deleting removes it from the public page.
  await page.getByTestId("portfolio-item").last().getByRole("button", { name: "Устгах" }).click();
  await expect(page.getByTestId("portfolio-item")).toHaveCount(1);
  await tab.goto(`/b/${slug}`);
  await expect(portfolio.getByTestId("portfolio-card")).toHaveCount(1);
  await visitor.close();
});
