import { seedProducts } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

/** A calendar day `n` days after today in Ulaanbaatar, "YYYY-MM-DD". */
const ubDay = (n: number) =>
  new Date(Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ulaanbaatar" }).format(new Date())) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

// SPEC-custom-order.md, O7: ready-made products at fixed prices; the тогооч takes the order → awaiting deposit.
test("a customer orders ready-made products and the тогооч takes the order", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Бэлэн Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedProducts(slug);

  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа" });

  // SPEC-design-v2.md: a product row opens the product; "Сагсанд нэмэх" goes on to the order form with it chosen.
  await tab.goto(`/b/${slug}`);
  await tab.getByTestId("product-card").filter({ hasText: "Эклер" }).click();
  await expect(tab.getByTestId("product-title")).toHaveText("Эклер");
  await tab.getByRole("button", { name: "Нэгээр нэмэх" }).click();
  await expect(tab.getByRole("button", { name: "Сагсанд нэмэх · 8,000₮" })).toBeVisible();
  await tab.getByLabel("Эклер: тоо ширхэг").fill("6");
  await tab.getByRole("button", { name: "Сагсанд нэмэх · 24,000₮" }).click();
  // More products are added on the order form. Retried: a change made before React hydrates the form is not seen by it.
  await expect(async () => {
    await tab.getByLabel("Алимны бялуу: тоо ширхэг").selectOption("1");
    await expect(tab.getByTestId("products-subtotal")).toHaveText("59,000₮", { timeout: 1000 });
  }).toPass();
  // The pie needs two days, so the earliest day moves when it is dropped.
  await expect(tab.getByTestId("earliest-date")).toContainText(ubDay(2));
  // Retried: a change made before React hydrates the form is not seen by it.
  await expect(async () => {
    await tab.getByLabel("Алимны бялуу: тоо ширхэг").selectOption("0");
    await expect(tab.getByTestId("products-subtotal")).toHaveText("24,000₮", { timeout: 1000 });
  }).toPass();
  await expect(tab.getByTestId("earliest-date")).toContainText(ubDay(0));
  await tab.getByLabel("Алимны бялуу: тоо ширхэг").selectOption("1");

  await tab.getByLabel("Огноо").fill(ubDay(5));
  await tab.getByRole("button", { name: "Захиалга илгээх" }).click();
  await expect(tab).toHaveURL(/\/orders\/[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  const code = tab.url().split("/").pop()!;
  await expect(tab.getByTestId("order-status")).toHaveText("Тогооч хүлээж авахыг хүлээж байна");
  await expect(tab.getByTestId("items-total")).toHaveText("59,000₮");
  expect((await lastNotification(baker.e164)).text).toContain(`${code}: бэлэн бүтээгдэхүүн 7 ш`);

  await page.goto("/dashboard/orders");
  await expect(page.getByTestId("order-row")).toContainText(code);
  await page.goto(`/dashboard/orders/${code}`);
  await expect(page.getByTestId("quote-form")).toHaveCount(0);
  await page.getByRole("button", { name: "Захиалгыг хүлээж авах" }).click();
  await expect(page.getByTestId("order-status")).toHaveText("Урьдчилгаа хүлээж буй");
  await expect(page.getByTestId("deposit-due")).toContainText("29,500₮");
  await expect(page.getByTestId("accept-products-form")).toHaveCount(0);
  expect((await lastNotification(customer.e164)).text).toContain(`${code} захиалгыг хүлээж авлаа. Урьдчилгаа 29,500₮`);

  await tab.reload();
  await expect(tab.getByTestId("order-status")).toHaveText("Урьдчилгаа хүлээж байна");
  await expect(tab.getByTestId("current-quote")).toContainText("Захиалгын дүн");

  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto(`/b/${slug}/order/products`);
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await client.close();
});

test("a guest's chosen products survive the login", async ({ page }) => {
  await registerUser(page);
  const slug = await openBakery(page, "Зочин Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedProducts(slug);
  await page.context().clearCookies();

  await page.goto(`/b/${slug}`);
  await page.getByTestId("product-card").filter({ hasText: "Эклер" }).click();
  await page.getByLabel("Эклер: тоо ширхэг").fill("3");
  await page.getByRole("button", { name: /Сагсанд нэмэх/ }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  const next = new URL(page.url()).searchParams.get("next")!;
  expect(next.startsWith(`/b/${slug}/order/products?qty.`)).toBe(true);
  expect(next).toMatch(/\?qty\.\w+=3$/);
});
