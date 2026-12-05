import sharp from "sharp";
import { seedCustomOrder, seedExamplePricing } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

// Site design: every page the тогооч uses fits a phone, and what can be tapped is big enough.
test("the тогооч's pages fit a phone", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await registerUser(page);
  const slug = await openBakery(page, "Хуудас Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedExamplePricing(slug);
  await page.goto("/dashboard/storefront/products");
  const add = page.getByRole("form", { name: "Бүтээгдэхүүн нэмэх" });
  await add.getByLabel("Нэр").fill("Маш урт нэртэй гүзээлзгэнэтэй цөцгийтэй торт");
  await add.getByLabel("Үнэ ₮").fill("55000");
  await add.locator('input[type="file"]').setInputFiles({
    name: "p.jpg",
    mimeType: "image/jpeg",
    buffer: await sharp({ create: { width: 400, height: 400, channels: 3, background: "#e9c46a" } }).jpeg().toBuffer(),
  });
  await add.getByRole("button", { name: "Бүтээгдэхүүн нэмэх" }).click();
  await expect(page.getByTestId("product-item")).toHaveCount(1);

  const client = await newClient(browser);
  const customer = await registerUser(await client.newPage(), { name: "Сараа" });
  const code = seedCustomOrder(slug, customer.e164, "PGES-2345");

  for (const path of [
    "/dashboard",
    "/dashboard/orders",
    `/dashboard/orders/${code}`,
    "/dashboard/payouts",
    "/dashboard/reviews",
    "/dashboard/bakery/profile",
    "/dashboard/storefront",
    "/dashboard/storefront/cake",
    "/dashboard/storefront/products",
    "/dashboard/storefront/portfolio",
    "/dashboard/storefront/fulfillment",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(375);
    // Buttons and button-like links in the page itself.
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("main button, article button, .max-w-md button")]
        .filter((b) => b.offsetParent && b.getBoundingClientRect().height < 36)
        .map((b) => b.textContent),
    );
    expect(small, path).toEqual([]);
    await page.screenshot({ path: info.outputPath(`${path.replaceAll("/", "_").replace(code, "order")}.png`), fullPage: true });
  }
  await client.close();
});

test("a back button returns to the page the тогооч came from inside its section", async ({ page }) => {
  await registerUser(page);
  await openBakery(page);
  // From the dashboard: back to the dashboard.
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Бүтээгдэхүүн", exact: true }).click();
  await expect(page).toHaveURL("/dashboard/storefront/products");
  await page.getByRole("link", { name: "Самбар руу буцах" }).click();
  await expect(page).toHaveURL("/dashboard");
  // From the storefront settings: back there, not to the dashboard.
  await page.goto("/dashboard/storefront");
  await page.locator('a[href="/dashboard/storefront/products"]').first().click();
  await expect(page).toHaveURL("/dashboard/storefront/products");
  await page.getByRole("link", { name: "Самбар руу буцах" }).click();
  await expect(page).toHaveURL("/dashboard/storefront");
  // Opened directly: the link's own page.
  await page.goto("/dashboard/storefront/products");
  await page.getByRole("link", { name: "Самбар руу буцах" }).click();
  await expect(page).toHaveURL("/dashboard");
});
