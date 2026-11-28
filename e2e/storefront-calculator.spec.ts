import { seedExamplePricing } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

test("a visitor builds a cake in the calculator: 2 кг + Шоколад + Цэцэг = 100,000₮", async ({ page, browser }) => {
  await registerUser(page);
  const slug = await openBakery(page, "Тооцоолуурын Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedExamplePricing(slug);

  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  await tab.goto(`/b/${slug}`);

  const calc = tab.getByRole("region", { name: "Custom торт — үнийн тооцоолуур" });
  await expect(calc).toBeVisible();
  // First size is preselected.
  await expect(calc.getByTestId("quote-total")).toHaveText("45,000₮");

  await calc.getByRole("radio", { name: /2 кг/ }).check();
  await expect(calc.getByTestId("quote-total")).toHaveText("80,000₮");

  await calc.getByLabel("Амт").selectOption({ label: "Шоколад (+5,000₮)" });
  await calc.getByRole("checkbox", { name: /Цэцэг/ }).check();
  await expect(calc.getByTestId("quote-total")).toHaveText("100,000₮");
  await expect(calc).toContainText("Амт: Шоколад");
  await expect(calc).toContainText("Хамгийн багадаа 3 хоногийн өмнө");

  // Multi-choice adds up; unticking takes it back off.
  await calc.getByRole("checkbox", { name: /Бичиг/ }).check();
  await expect(calc.getByTestId("quote-total")).toHaveText("103,000₮");
  await calc.getByRole("checkbox", { name: /Цэцэг/ }).uncheck();
  await expect(calc.getByTestId("quote-total")).toHaveText("88,000₮");

  // "Захиалах" carries the selection to the order form.
  await expect(calc.getByTestId("order-link")).toHaveAttribute("href", new RegExp(`^/b/${slug}/order\\?size=[^&]+(&opt=[^&]+){2}$`));

  await tab.setViewportSize({ width: 375, height: 812 });
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await visitor.close();
});

test("no calculator is shown before the bakery sets any sizes", async ({ page }) => {
  await registerUser(page);
  const slug = await openBakery(page);
  await page.goto(`/b/${slug}`); // owner preview
  await expect(page.getByTestId("bakery-title")).toBeVisible();
  await expect(page.getByRole("region", { name: "Custom торт — үнийн тооцоолуур" })).toHaveCount(0);
  await expect(page.getByTestId("builder-card")).toHaveCount(0); // nothing to order yet
});
