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

  // Filters open from the search box (SPEC-design-v2.md).
  await tab.goto("/");
  const search = tab.getByRole("searchbox", { name: "Бэйкери хайх" });
  const filters = tab.getByRole("navigation", { name: "Шүүлтүүр" });
  await expect(filters).toBeHidden();
  await search.click();
  // As on the canvas: "Түргэн хайлт" with the quick filters until something is typed.
  await expect(tab.getByTestId("search-panel")).toContainText("Түргэн хайлт");
  await expect(filters.getByRole("link")).toHaveCount(3);
  // Events have no shortcut; a link with ?event= still filters and shows as a chosen filter.
  await tab.goto("/?event=wedding");
  const chosen = tab.getByRole("list", { name: "Сонгосон шүүлтүүр" });
  await expect(chosen.getByRole("link", { name: "Хурим шүүлтүүрийг арилгах" })).toBeVisible();

  // A district is found by typing its name; the other filters stay.
  await search.fill("хан-уул");
  await tab.keyboard.press("Enter");
  await expect(tab).toHaveURL(/q=/);
  await expect(tab).toHaveURL(/event=wedding/);
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Хан-Уул");
  await expect(card).not.toContainText("₮"); // no price on the card

  // Old links with a district still work, and the district shows as a chosen filter.
  await tab.goto("/?district=khan_uul&district=nalaikh&event=wedding");
  await expect(card).toHaveCount(1);
  await expect(chosen.getByRole("link", { name: "Налайх шүүлтүүрийг арилгах" })).toBeVisible();

  // Search by name, as you type: the bakery is suggested and opens at its top, even from far down the list.
  await tab.goto("/?event=wedding");
  await tab.evaluate(() => (document.body.style.minHeight = "3000px"));
  await tab.mouse.wheel(0, 900);
  await tab.mouse.wheel(0, -100); // a little back up brings the search
  await expect(tab.getByTestId("home-header")).toHaveAttribute("data-hidden", "false");
  await search.fill(name.toLowerCase());
  await expect(tab.getByTestId("search-panel")).toContainText("Санал болгох");
  await tab.getByTestId("search-panel").getByRole("link", { name: new RegExp(name) }).click();
  await expect(tab).toHaveURL(`/b/${slug}`);
  await expect.poll(() => tab.evaluate(() => window.scrollY)).toBe(0);
  await tab.goBack();

  // This bakery does not deliver; custom cakes it does (it has cake sizes).
  await tab.goto("/?event=wedding");
  await search.click();
  await filters.getByRole("link", { name: /^Хүргэлттэй бэйкери/ }).click();
  await expect(tab).toHaveURL(/delivery=1/);
  await expect(card).toHaveCount(0);
  await chosen.getByRole("link", { name: "Хүргэлттэй шүүлтүүрийг арилгах" }).click();
  await expect(tab).not.toHaveURL(/delivery=1/); // the next links are only right on the new page
  await search.click();
  await filters.getByRole("link", { name: /^Захиалгат торт хийдэг/ }).click();
  await expect(tab).toHaveURL(/custom=1/);
  await expect(card).toHaveCount(1);
  await chosen.getByRole("link", { name: "Хурим шүүлтүүрийг арилгах" }).click();
  await expect(tab).toHaveURL(/\/\?custom=1$/); // the next chip's link is only right on the new page
  await chosen.getByRole("link", { name: "Захиалгат торт хийдэг шүүлтүүрийг арилгах" }).click();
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

test("the home page: photos take turns in the list, the top slides away and comes back", async ({ page, browser }, info) => {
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
  // A swipe across the small square, start and end inside it.
  await tab.mouse.move(box.x + box.width - 4, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(box.x + 6, box.y + box.height / 2, { steps: 4 });
  await tab.mouse.up();
  await expect(photos).not.toHaveAttribute("data-current", now!);
  await expect(tab).toHaveURL(/\/$/); // a swipe does not open the bakery

  // SPEC-design-v2.md: scrolling down slides the search away, a little back up brings it again.
  const top = tab.getByTestId("home-header");
  await tab.evaluate(() => window.scrollTo(0, 0));
  await expect(top).toHaveAttribute("data-hidden", "false");
  await tab.screenshot({ path: info.outputPath("home.png") });
  await tab.evaluate(() => {
    document.body.style.minHeight = "2000px"; // enough to scroll however few bakeries there are
  });
  await tab.mouse.wheel(0, 500);
  await expect(top).toHaveAttribute("data-hidden", "true");
  await tab.screenshot({ path: info.outputPath("home-scrolled.png") });
  await tab.mouse.wheel(0, -120);
  await expect(top).toHaveAttribute("data-hidden", "false");
  // It slides back in (250 ms), then sits at the top of the screen.
  await expect.poll(async () => Math.round((await top.boundingBox())!.y)).toBe(0);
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
  // The filters open with the focus on the search box (CSS), no script needed.
  const search = tab.getByRole("searchbox", { name: "Бэйкери хайх" });
  await search.click();
  await tab.getByRole("navigation", { name: "Шүүлтүүр" }).getByRole("link", { name: /^Хүргэлттэй бэйкери/ }).click();
  await expect(tab).toHaveURL(/delivery=1/);
  await expect(tab.getByTestId("result-count")).toBeVisible();
  await search.fill("налайх");
  await search.press("Enter");
  await expect(tab).toHaveURL(/delivery=1.*q=/);
  await expect(tab.getByRole("link", { name: "Хүргэлттэй шүүлтүүрийг арилгах" })).toBeVisible();
  await context.close();
});
