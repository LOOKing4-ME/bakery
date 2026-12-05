import { seedExamplePricing } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

test("a visitor builds a cake step by step; the price follows and the draft survives a reload", async ({ page, browser }, info) => {
  await registerUser(page);
  const slug = await openBakery(page);
  await completeProfile(page);
  seedExamplePricing(slug);
  approveBakery(slug);

  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto(`/b/${slug}`);
  await tab.getByTestId("builder-card").click();
  await expect(tab).toHaveURL(`/b/${slug}/cake`);
  await expect(tab.getByRole("navigation", { name: "Үндсэн цэс" })).toBeHidden();

  // One shape and one colour ticked: those steps are skipped (seed: shape, size, tier, flavor, decoration, writing, photos).
  const price = tab.getByTestId("cake-price");
  await expect(tab.getByTestId("step-count")).toHaveText("1 / 6");
  await expect(tab.getByRole("heading", { level: 1 })).toHaveText("Хэлбэр, хэмжээгээ сонго");
  await expect(price).toHaveText("45,000₮");
  await tab.getByRole("radio", { name: /2 кг/ }).check();
  await expect(price).toHaveText("80,000₮");
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await tab.getByRole("button", { name: "Дараах: Давхар" }).click();
  await tab.getByRole("radio", { name: /2 давхар/ }).check();
  await expect(price).toHaveText("95,000₮");
  // Back to 1 кг: two tiers no longer fit, so the cake drops to one.
  await tab.getByRole("button", { name: "Буцах" }).click();
  await tab.getByRole("radio", { name: /1 кг/ }).check();
  await tab.getByRole("button", { name: "Дараах: Давхар" }).click();
  await expect(tab.getByRole("radio", { name: /1 давхар/ })).toBeChecked();
  await expect(price).toHaveText("45,000₮");
  // Picking two tiers anyway moves the cake up to 2 кг, and says so; then back to one tier on 1 кг.
  await expect(tab.getByText("2 кг болно · +15,000₮")).toBeVisible();
  await tab.getByRole("radio", { name: /2 давхар/ }).check();
  await expect(price).toHaveText("95,000₮");
  await tab.getByRole("radio", { name: /1 давхар/ }).check();
  await tab.getByRole("button", { name: "Буцах" }).click();
  await tab.getByRole("radio", { name: /1 кг/ }).check();
  await tab.getByRole("button", { name: "Дараах: Давхар" }).click();
  await expect(price).toHaveText("45,000₮");

  await tab.getByRole("button", { name: "Дараах: Амт" }).click();
  await tab.getByRole("radio", { name: /Шоколад/ }).check();
  await tab.screenshot({ path: info.outputPath("builder-flavor.png") });
  await tab.getByRole("button", { name: "Дараах: Чимэглэл" }).click();
  await tab.getByRole("checkbox", { name: /Цэцэг/ }).check();
  await expect(price).toHaveText("65,000₮");
  await tab.screenshot({ path: info.outputPath("builder-decoration.png") });

  // The draft stays in this tab.
  await tab.reload();
  await expect(tab.getByRole("checkbox", { name: /Цэцэг/ })).toBeChecked();
  await expect(price).toHaveText("65,000₮");
  // Browser back is the previous step.
  await tab.goBack();
  await expect(tab.getByRole("heading", { level: 1 })).toHaveText("Амтаа сонго");
  await tab.goForward();

  await tab.getByRole("button", { name: "Дараах: Тайлбар" }).click();
  await expect(tab.getByLabel(/Тортон дээрх бичиг/)).toHaveCount(0); // writing not ticked in the seed
  await tab.getByLabel("Нэмэлт тайлбар").fill("Самартай");
  await tab.getByRole("button", { name: "Дараах: Зураг" }).click();
  await expect(tab.getByRole("link", { name: "Нэвтрэх" })).toBeVisible();
  await tab.getByRole("button", { name: "Дараах: Огноо, хүргэлт" }).click();
  await expect(tab.getByTestId("cake-summary")).toContainText("Шоколад");
  await expect(tab.getByTestId("cake-summary")).toContainText("Цэцэг");
});

test("a bakery that is not ready has no builder", async ({ page }) => {
  await registerUser(page);
  const slug = await openBakery(page);
  expect((await page.goto(`/b/${slug}/cake`))?.status()).toBe(404);
});

test("a signed-in customer sends the cake; both sides see it on the order", async ({ page, browser }, info) => {
  await registerUser(page);
  const slug = await openBakery(page);
  await completeProfile(page);
  seedExamplePricing(slug);
  approveBakery(slug);

  const customer = await (await newClient(browser)).newPage();
  await registerUser(customer, { name: "Сараа" });
  await customer.goto(`/b/${slug}/cake`);
  await customer.getByRole("radio", { name: /2 кг/ }).check();
  await customer.getByRole("button", { name: "Дараах: Давхар" }).click();
  await customer.getByRole("radio", { name: /2 давхар/ }).check();
  await customer.getByRole("button", { name: "Дараах: Амт" }).click();
  await customer.getByLabel("Амтны тайлбар").fill("Бага чихэртэй");
  await customer.getByRole("button", { name: "Дараах: Чимэглэл" }).click();
  await customer.getByRole("checkbox", { name: /Цэцэг/ }).check();
  await customer.getByRole("button", { name: "Дараах: Тайлбар" }).click();
  await customer.getByLabel("Нэмэлт тайлбар").fill("Самартай");
  await customer.getByRole("button", { name: "Дараах: Зураг" }).click();
  await customer.getByRole("button", { name: "Дараах: Огноо, хүргэлт" }).click();

  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Хэзээ, хаанаас авах вэ?");
  await customer.getByRole("radio", { name: "14–16" }).check();
  await customer.getByLabel("Тогоочид хэлэх зүйл").fill("Орой авна");
  await customer.setViewportSize({ width: 375, height: 812 });
  expect(await customer.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await customer.screenshot({ path: info.outputPath("when.png") });
  await customer.getByRole("button", { name: "Хүсэлт илгээх" }).click();

  await expect(customer).toHaveURL(/\/orders\/[A-Z0-9-]+$/);
  const code = customer.url().split("/").pop()!;
  const cake = customer.getByTestId("cake-snapshot");
  await expect(cake).toContainText("2 давхар");
  await expect(cake).toContainText("Цэцэг");
  await expect(cake).toContainText("Самартай");
  await expect(cake).toContainText("Амт: Бага чихэртэй"); // each step's note under its name
  await expect(customer.getByTestId("estimate")).toContainText("110,000₮"); // 80,000 + 15,000 + 15,000
  await expect(customer.getByText(/14–16/)).toBeVisible();
  await cake.screenshot({ path: info.outputPath("order-cake.png") });

  await page.goto(`/dashboard/orders/${code}`);
  await expect(page.getByTestId("cake-snapshot")).toContainText("Цэцэг");
  await expect(page.getByText("Орой авна")).toBeVisible();
});
