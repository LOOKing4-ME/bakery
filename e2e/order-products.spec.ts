import { seedProducts } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

/** A calendar day `n` days after today in Ulaanbaatar, "YYYY-MM-DD". */
const ubDay = (n: number) =>
  new Date(Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ulaanbaatar" }).format(new Date())) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

// Ready-made products at fixed prices: a cart of one bakery, then the whole amount is paid at once; no request, no
// waiting for the тогооч, who hears of it once it is paid. No event type is asked.
test("a customer fills a cart, pays in full, and the тогооч gets a paid order", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Бэлэн Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedProducts(slug);

  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа" });

  // «Сагсанд нэмэх» keeps the customer on the product; the cart button shows what is in it.
  await tab.goto(`/b/${slug}`);
  await tab.getByTestId("product-card").filter({ hasText: "Эклер" }).click();
  await expect(tab.getByTestId("product-title")).toHaveText("Эклер");
  await tab.getByRole("button", { name: "Нэгээр нэмэх" }).click();
  await expect(tab.getByRole("button", { name: "Сагсанд нэмэх · 8,000₮" })).toBeVisible();
  await tab.getByLabel("Эклер: тоо ширхэг").fill("6");
  await tab.getByRole("button", { name: "Сагсанд нэмэх · 24,000₮" }).click();
  await expect(tab.getByText("Сагсанд нэмэгдлээ")).toBeVisible();
  await expect(tab).toHaveURL(/\/b\/[^/]+\/p\//);
  await expect(tab.getByTestId("cart-link")).toHaveText("Сагс · 6");

  // Another product from the bakery page; the cart follows there too.
  await tab.goto(`/b/${slug}`);
  await expect(tab.getByTestId("cart-link")).toHaveText("Сагс · 6 бүтээгдэхүүн");
  await tab.getByTestId("product-card").filter({ hasText: "Алимны бялуу" }).click();
  await tab.getByRole("button", { name: /Сагсанд нэмэх/ }).click();
  await tab.getByTestId("cart-link").click();

  await expect(tab).toHaveURL(new RegExp(`/b/${slug}/order/products\\?`));
  await expect(tab.getByTestId("products-subtotal")).toHaveText("59,000₮");
  await expect(tab.getByLabel("Төрөл (заавал биш)")).toHaveCount(0); // no event type for ready-made products
  // The pie needs two days, so the earliest day moves when it is dropped; the cart follows the change.
  await expect(tab.getByTestId("earliest-date")).toContainText(ubDay(2));
  await expect(async () => {
    await tab.getByLabel("Алимны бялуу: тоо ширхэг").selectOption("0");
    await expect(tab.getByTestId("products-subtotal")).toHaveText("24,000₮", { timeout: 1000 });
  }).toPass();
  await expect(tab.getByTestId("earliest-date")).toContainText(ubDay(0));
  await tab.getByLabel("Алимны бялуу: тоо ширхэг").selectOption("1");
  await tab.setViewportSize({ width: 375, height: 812 });
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await tab.screenshot({ path: info.outputPath("cart.png"), fullPage: true });

  await tab.getByLabel("Огноо").fill(ubDay(5));
  await tab.getByRole("button", { name: "Төлбөр төлөх" }).click();
  await expect(tab).toHaveURL(/\/orders\/[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  const code = tab.url().split("/").pop()!;
  // Straight to paying the whole amount; the тогооч has not been told yet.
  const pay = tab.getByTestId("main-action").getByRole("button");
  await expect(pay).toHaveText("Төлбөр төлөх · 59,000₮");
  await expect(tab.getByText("Урьдчилгаа (100%)")).toHaveCount(0);
  await tab.screenshot({ path: info.outputPath("pay.png") });
  expect((await lastNotification(baker.e164).catch(() => ({ text: "" }))).text).not.toContain(code);

  await pay.click();
  await tab.getByTestId("payment-panel").getByRole("button", { name: /Төлсөн гэж дуурайх/ }).click();
  await expect(tab.getByTestId("paid-screen")).toContainText("59,000₮");
  expect((await lastNotification(baker.e164)).text).toContain(code);

  await page.goto(`/dashboard/orders/${code}`);
  await expect(page.getByTestId("order-status")).toHaveText("Хийж байна");
  await expect(page.getByTestId("accept-products-form")).toHaveCount(0);

  // The cart is empty again.
  await tab.goto(`/b/${slug}`);
  await expect(tab.getByTestId("product-card").first()).toBeVisible();
  await expect(tab.getByTestId("cart-link")).toHaveCount(0);
  void customer;
  await client.close();
});

test("a guest's cart survives the login", async ({ page }) => {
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
  await page.getByTestId("cart-link").click();
  await expect(page).toHaveURL(/\/login\?next=/);
  const next = new URL(page.url()).searchParams.get("next")!;
  expect(next.startsWith(`/b/${slug}/order/products?qty.`)).toBe(true);
  expect(next).toMatch(/\?qty\.\w+=3$/);
});
