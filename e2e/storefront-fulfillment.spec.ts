import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

test("an owner sets pickup and delivery; visitors see the terms", async ({ page, browser }) => {
  await registerUser(page);
  const slug = await openBakery(page, "Хүргэлтийн Бялуу");
  await completeProfile(page);
  approveBakery(slug);

  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  await tab.goto(`/b/${slug}`);
  await expect(tab.getByTestId("delivery-info")).toHaveText("Хүргэлтгүй, зөвхөн очиж авна");

  await page.goto("/dashboard/storefront");
  await page.getByRole("link", { name: "Хүргэлт", exact: true }).click();
  await expect(page).toHaveURL("/dashboard/storefront/fulfillment");
  await expect(page.getByText("Хаяг: ХУД, 3-р хороо, 12-р байр")).toBeVisible();

  // Delivery without districts is refused.
  await page.getByLabel("Хүргэлт", { exact: true }).check();
  await page.getByLabel("Хүргэлтийн төлбөр ₮").fill("5000");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("form-error")).toContainText("дүүргээ");
  // What was typed survives the refused save.
  await expect(page.getByLabel("Хүргэлт", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Хүргэлтийн төлбөр ₮")).toHaveValue("5000");

  await page.getByLabel("Хан-Уул").check();
  await page.getByLabel("Баянгол").check();
  // Deposit share: 50% by default, the owner raises it.
  await expect(page.getByLabel("Урьдчилгаа %")).toHaveValue("50");
  await page.getByLabel("Урьдчилгаа %").fill("60");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Урьдчилгаа %")).toHaveValue("60");

  await tab.reload();
  await expect(tab.getByTestId("delivery-info")).toHaveText("5,000₮ · Баянгол, Хан-Уул");
  await expect(tab.getByText("ХУД, 3-р хороо, 12-р байр")).toBeVisible();

  // Turning everything off is refused.
  await page.reload();
  await page.getByLabel("Очиж авах").uncheck();
  await page.getByLabel("Хүргэлт", { exact: true }).uncheck();
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("form-error")).toContainText("аль нэгийг");

  // Delivery only: the pickup address disappears from the public page.
  await page.getByLabel("Хүргэлт", { exact: true }).check();
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("saved")).toBeVisible();
  await tab.reload();
  await expect(tab.getByText("ХУД, 3-р хороо, 12-р байр")).toHaveCount(0);
  await expect(tab.getByTestId("delivery-info")).toContainText("5,000₮");

  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await visitor.close();
});
