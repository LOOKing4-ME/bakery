import sharp from "sharp";
import { seedExamplePricing } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

test("visitors find an approved bakery by district and event (spec: Хан-Уул + Хурим)", async ({ page, browser }) => {
  const name = `Олдох Бялуу ${Date.now().toString(36)}`;
  await registerUser(page);
  const slug = await openBakery(page, name);
  await completeProfile(page);

  await page.goto("/dashboard/storefront");
  await page.getByLabel("Дүүрэг").selectOption("khan_uul");
  await page.getByLabel("Хурим").check();
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("intro-saved")).toBeVisible();
  seedExamplePricing(slug);

  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  const card = tab.getByTestId("bakery-card").filter({ hasText: name });

  // Not listed before approval.
  await tab.goto("/?district=khan_uul&event=wedding");
  await expect(card).toHaveCount(0);

  approveBakery(slug);

  // Filter through the form.
  await tab.goto("/");
  const filters = tab.getByRole("navigation", { name: "Шүүлтүүр" });
  await filters.getByRole("link", { name: "Хурим" }).click();
  await expect(tab).toHaveURL(/event=wedding/);
  await expect(filters.getByRole("link", { name: "Хурим" })).toHaveAttribute("aria-current", "true");

  // The district sheet: a modal dialog that Esc closes, giving the focus back, and that keeps the other filters.
  const opener = filters.getByRole("button", { name: /Дүүрэг/ });
  await opener.click();
  const sheet = tab.getByRole("dialog", { name: "Дүүрэг сонгох" });
  await expect(sheet).toBeVisible();
  await tab.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  await sheet.getByLabel("Хан-Уул").check();
  await sheet.getByLabel("Налайх").check();
  await sheet.getByRole("button", { name: "Шүүх" }).click();
  await expect(tab).toHaveURL(/event=wedding.*district=khan_uul|district=.*event=wedding/);
  await expect(opener).toHaveText("Дүүрэг · 2");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Хан-Уул");
  await expect(card).not.toContainText("₮"); // no price on the card

  // Search keeps the filters and finds by name.
  await tab.getByRole("searchbox", { name: "Бэйкери хайх" }).fill(name.toLowerCase());
  await tab.keyboard.press("Enter");
  await expect(tab).toHaveURL(/q=/);
  await expect(tab).toHaveURL(/event=wedding/);
  await expect(card).toHaveCount(1);

  // This bakery does not deliver.
  await filters.getByRole("link", { name: "Хүргэлттэй" }).click();
  await expect(card).toHaveCount(0);
  await filters.getByRole("link", { name: "Бүгд" }).click();
  await expect(tab).toHaveURL(/\/$/);

  // Not in other combinations.
  await tab.goto("/?district=nalaikh&event=wedding");
  await expect(card).toHaveCount(0);
  await tab.goto("/?district=khan_uul&event=corporate");
  await expect(card).toHaveCount(0);

  // Junk filters are ignored rather than failing.
  const junk = await tab.goto("/?district=toString&event=__proto__&page=abc");
  expect(junk?.status()).toBe(200);

  // The card opens the bakery page.
  await tab.goto("/?district=khan_uul&event=wedding");
  await card.click();
  await expect(tab).toHaveURL(`/b/${slug}`);

  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto("/");
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await visitor.close();
});

test("the home page: photos rotate and swipe, the top fades while the filters stay", async ({ page, browser }, info) => {
  const name = `Зурагт Бялуу ${Date.now().toString(36)}`;
  await registerUser(page);
  const slug = await openBakery(page, name);
  await completeProfile(page);
  await page.goto("/dashboard/storefront/products");
  for (const [i, color] of ["#e9c46a", "#e76f51"].entries()) {
    const add = page.getByRole("form", { name: "Бүтээгдэхүүн нэмэх" });
    await add.getByLabel("Нэр").fill(`Бүтээгдэхүүн ${i}`);
    await add.getByLabel("Үнэ ₮").fill("5000");
    await add.locator('input[type="file"]').setInputFiles({
      name: "p.jpg",
      mimeType: "image/jpeg",
      buffer: await sharp({ create: { width: 600, height: 400, channels: 3, background: color } }).jpeg().toBuffer(),
    });
    await add.getByRole("button", { name: "Бүтээгдэхүүн нэмэх" }).click();
    await expect(page.getByTestId("product-item")).toHaveCount(i + 1);
  }
  approveBakery(slug);

  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  await tab.setViewportSize({ width: 375, height: 600 });
  await tab.goto("/");
  const card = tab.getByTestId("bakery-card").filter({ hasText: name });
  const photos = card.getByTestId("card-photos");
  await card.scrollIntoViewIfNeeded();
  await expect(photos).toHaveAttribute("data-current", "1", { timeout: 8000 }); // by itself
  const now = await photos.getAttribute("data-current");
  const box = (await photos.boundingBox())!;
  await tab.mouse.move(box.x + 250, box.y + 60);
  await tab.mouse.down();
  await tab.mouse.move(box.x + 60, box.y + 60);
  await tab.mouse.up();
  await expect(photos).not.toHaveAttribute("data-current", now!);
  await expect(tab).toHaveURL(/\/$/); // a swipe does not open the bakery

  const top = tab.getByTestId("home-top");
  await tab.evaluate(() => window.scrollTo(0, 0));
  await expect(top).toHaveCSS("opacity", "1");
  await tab.screenshot({ path: info.outputPath("home.png") });
  await tab.evaluate(() => {
    document.body.style.minHeight = "2000px"; // enough to scroll however few bakeries there are
    window.scrollTo(0, 500);
  });
  await expect(top).toHaveCSS("opacity", "0");
  const bar = (await tab.getByRole("navigation", { name: "Шүүлтүүр" }).boundingBox())!;
  expect(Math.round(bar.y)).toBe(0);
  await tab.screenshot({ path: info.outputPath("home-scrolled.png") });
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // Less motion: nothing rotates by itself.
  await tab.emulateMedia({ reducedMotion: "reduce" });
  await tab.goto("/");
  await card.scrollIntoViewIfNeeded();
  await tab.waitForTimeout(4000);
  await expect(photos).toHaveAttribute("data-current", "0");
  await visitor.close();
});

test("home filters work without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const tab = await context.newPage();
  await tab.goto("/");
  await tab.getByRole("navigation", { name: "Шүүлтүүр" }).getByRole("link", { name: "Хүргэлттэй" }).click();
  await expect(tab).toHaveURL(/delivery=1/);
  await expect(tab.getByTestId("result-count")).toBeVisible();
  await tab.getByRole("combobox", { name: "Дүүрэг" }).selectOption("nalaikh");
  await tab.getByRole("button", { name: "Шүүх" }).click();
  await expect(tab).toHaveURL(/delivery=1.*district=nalaikh/);
  await context.close();
});
