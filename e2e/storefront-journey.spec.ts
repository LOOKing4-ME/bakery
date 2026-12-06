import sharp from "sharp";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { seedCakeChoices } from "./db";

const photo = (color: string) =>
  sharp({ create: { width: 400, height: 400, channels: 3, background: color } }).jpeg().toBuffer();

/** SPEC-storefront end to end, through the UI: set up a shop, get approved, get found, get a price. */
test("an owner sets up the whole storefront; a customer finds it and prices a cake", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const name = `Аяны Бялуу ${Date.now().toString(36)}`;
  const owner = await registerUser(page, { name: "Аян" });
  const slug = await openBakery(page, name);
  await completeProfile(page, "Аян Бат");

  // Introduction.
  await page.goto("/dashboard/storefront");
  await page.getByLabel("Бидний тухай").fill("Хуримын болон төрсөн өдрийн торт.");
  await page.getByLabel("Дүүрэг").selectOption("khan_uul");
  await page.getByLabel("Хурим").check();
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("intro-saved")).toBeVisible();

  // Portfolio and a product.
  await page.goto("/dashboard/storefront/portfolio");
  const addPhoto = page.getByRole("form", { name: "Зураг нэмэх" });
  await addPhoto.getByLabel("Зураг").setInputFiles({ name: "w.jpg", mimeType: "image/jpeg", buffer: await photo("#e9c46a") });
  await addPhoto.getByLabel("Арга хэмжээ").selectOption("wedding");
  await addPhoto.getByLabel("Тайлбар").fill("Гурван давхар хуримын торт");
  await addPhoto.getByRole("button", { name: "Зураг нэмэх" }).click();
  await expect(page.getByTestId("portfolio-item")).toHaveCount(1);

  await page.goto("/dashboard/storefront/products");
  const addProduct = page.getByRole("form", { name: "Бүтээгдэхүүн нэмэх" });
  await addProduct.getByLabel("Нэр").fill("Капкейк (6 ш)");
  await addProduct.getByLabel("Үнэ ₮").fill("24000");
  await addProduct.getByRole("button", { name: "Бүтээгдэхүүн нэмэх" }).click();
  await expect(page.getByTestId("product-item")).toHaveCount(1);

  // Delivery to Khan-Uul.
  await page.goto("/dashboard/storefront/fulfillment");
  await page.getByLabel("Хүргэлт", { exact: true }).check();
  await page.getByLabel("Хүргэлтийн төлбөр ₮").fill("5000");
  await page.getByLabel("Хан-Уул").check();
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("saved")).toBeVisible();

  // Before approval the public cannot see it (criterion 1).
  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  expect((await tab.goto(`/b/${slug}`))?.status()).toBe(404);

  approveBakery(slug);
  // «Өөрийн торт бүтээх»: 2 кг 80,000 · Шоколад +5,000 · Цэцэг +15,000 and the rest (cake-setup.spec.ts ticks them by hand).
  seedCakeChoices(slug);

  // Found on the home page with Хан-Уул + Хурим (criterion 3).
  await tab.goto("/?district=khan_uul&event=wedding");
  const card = tab.getByTestId("bakery-card").filter({ hasText: name });
  await expect(card).toContainText("Хан-Уул · Хүргэлттэй");
  await expect(card).not.toContainText("₮");
  await card.click();
  await expect(tab).toHaveURL(`/b/${slug}`);

  // Every section is there.
  await expect(tab.getByTestId("bakery-about")).toHaveText("Хуримын болон төрсөн өдрийн торт.");
  await expect(tab.getByRole("region", { name: "Өмнөх ажлууд" })).toContainText("Гурван давхар хуримын торт");
  await expect(tab.getByRole("region", { name: "Бэлэн бүтээгдэхүүн" })).toContainText("24,000₮");
  await expect(tab.getByTestId("delivery-info")).toHaveText("5,000₮ · Хан-Уул");

  // The builder: 80,000 + 5,000 + 15,000 = 100,000₮ (criterion 2).
  await tab.goto(`/b/${slug}/cake`);
  await tab.getByRole("radio", { name: /2 кг/ }).check();
  for (const next of ["Давхар", "Амт"]) await tab.getByRole("button", { name: `Дараах: ${next}` }).click();
  await tab.getByRole("radio", { name: /Шоколад/ }).check();
  await tab.getByRole("button", { name: "Дараах: Чимэглэл" }).click();
  await tab.getByRole("checkbox", { name: /Цэцэг/ }).check();
  await expect(tab.getByTestId("cake-price")).toHaveText("100,000₮");

  // SPEC-design-v2.md: no cover; the "Өөрийн торт бүтээх" card leads to the cake; products in rows; nothing sideways.
  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto(`/b/${slug}`);
  await expect(tab.getByTestId("product-card").first()).toBeVisible();
  await tab.screenshot({ path: info.outputPath("bakery-top.png") });
  await tab.getByTestId("builder-card").click();
  await expect(tab).toHaveURL(`/b/${slug}/cake`);
  await tab.goBack();
  await tab.screenshot({ path: info.outputPath("bakery-scrolled.png") });
  // The last line of the page is not hidden behind the floating navigation.
  await tab.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const last = (await tab.getByTestId("delivery-info").boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual((await tab.getByRole("navigation", { name: "Үндсэн цэс" }).boundingBox())!.y);
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // Nothing private in the HTML (criterion 6). The phone shown is the contact number the owner kept.
  const html = await (await tab.request.get(`/b/${slug}`)).text();
  for (const secret of ["УБ12345678", "5012345678", "•••• 5678", "Аян Бат"]) expect(html).not.toContain(secret);
  expect(html).toContain(`${owner.local.slice(0, 4)} ${owner.local.slice(4)}`);

  await visitor.close();
});
