import { type Page } from "@playwright/test";
import sharp from "sharp";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

const photo = (color: string) =>
  sharp({ create: { width: 400, height: 400, channels: 3, background: color } }).jpeg().toBuffer();

async function pricingForm(page: Page, label: string, fields: Record<string, string>, button: string, check?: string) {
  const f = page.getByRole("form", { name: label });
  for (const [l, v] of Object.entries(fields)) await f.getByLabel(l).fill(v);
  if (check) await f.getByLabel(check).check();
  await f.getByRole("button", { name: button }).click();
}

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

  // Pricing: 2 кг 80,000 · Амт (single) Шоколад +5,000 · Чимэглэл (multi) Цэцэг +15,000.
  await page.goto("/dashboard/storefront/pricing");
  await pricingForm(page, "Хэмжээ нэмэх", { "Шинэ хэмжээний нэр": "2 кг", "Шинэ хэмжээний үнэ": "80000" }, "Хэмжээ нэмэх");
  await expect(page.getByTestId("size-row")).toHaveCount(1);
  await pricingForm(page, "Бүлэг нэмэх", { "Шинэ бүлгийн нэр": "Амт" }, "Бүлэг нэмэх");
  await pricingForm(page, "Амт-д сонголт нэмэх", { "Шинэ сонголтын нэр": "Шоколад", "Шинэ сонголтын үнэ": "5000" }, "Сонголт нэмэх");
  await pricingForm(page, "Бүлэг нэмэх", { "Шинэ бүлгийн нэр": "Чимэглэл" }, "Бүлэг нэмэх", "Олон сонголт");
  await pricingForm(page, "Чимэглэл-д сонголт нэмэх", { "Шинэ сонголтын нэр": "Цэцэг", "Шинэ сонголтын үнэ": "15000" }, "Сонголт нэмэх");
  await expect(page.getByTestId("option-row")).toHaveCount(2);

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

  // Calculator: 80,000 + 5,000 + 15,000 = 100,000₮ (criterion 2).
  const calc = tab.getByRole("region", { name: "Custom торт — үнийн тооцоолуур" });
  await calc.getByLabel("Амт").selectOption({ label: "Шоколад (+5,000₮)" });
  await calc.getByRole("checkbox", { name: /Цэцэг/ }).check();
  await expect(calc.getByTestId("quote-total")).toHaveText("100,000₮");

  // Site design: two fixed buttons above the navigation; the cover fades into a thin bar; nothing scrolls sideways.
  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto(`/b/${slug}`);
  const orderBar = tab.getByTestId("order-bar");
  await expect(orderBar.getByRole("button", { name: "Бүтээгдэхүүн захиалах" })).toBeVisible();
  const bar = (await orderBar.boundingBox())!;
  const nav = (await tab.getByRole("navigation", { name: "Үндсэн цэс" }).boundingBox())!;
  expect(Math.abs(bar.y + bar.height - nav.y)).toBeLessThanOrEqual(2);
  await expect(tab.getByTestId("bakery-bar")).toHaveAttribute("data-solid", "false");
  await tab.screenshot({ path: info.outputPath("bakery-top.png") });
  await orderBar.getByRole("link", { name: "Өөрийн торт бүтээх" }).click();
  await expect(tab.getByTestId("bakery-bar")).toHaveAttribute("data-solid", "true");
  await expect(calc.getByRole("heading")).toBeInViewport();
  await tab.screenshot({ path: info.outputPath("bakery-scrolled.png") });
  await tab.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(tab.getByTestId("bakery-intro")).not.toHaveCSS("opacity", "1");
  // The last line of the page is not hidden behind the fixed buttons.
  const last = (await tab.getByTestId("delivery-info").boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual((await orderBar.boundingBox())!.y);
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // Nothing private in the HTML (criterion 6). The phone shown is the contact number the owner kept.
  const html = await (await tab.request.get(`/b/${slug}`)).text();
  for (const secret of ["УБ12345678", "5012345678", "•••• 5678", "Аян Бат"]) expect(html).not.toContain(secret);
  expect(html).toContain(`${owner.local.slice(0, 4)} ${owner.local.slice(4)}`);

  await visitor.close();
});
