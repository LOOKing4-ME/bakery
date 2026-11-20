import sharp from "sharp";
import { seedExamplePricing } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastMessageTo } from "./outbox";

const photo = () => sharp({ create: { width: 300, height: 300, channels: 3, background: "#f4a261" } }).jpeg().toBuffer();

// SPEC-custom-order.md, O3: calculator → login → pre-filled request with a photo → the тогооч gets an SMS.
test("a customer sends a custom-cake request from the calculator", async ({ page, browser }) => {
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Захиалгын Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedExamplePricing(slug);

  const client = await newClient(browser);
  const tab = await client.newPage();
  await tab.goto(`/b/${slug}`);
  const calc = tab.getByRole("region", { name: "Custom торт — үнийн тооцоолуур" });
  await calc.getByRole("radio", { name: /2 кг/ }).check();
  await calc.getByLabel("Амт").selectOption({ label: "Шоколад (+5,000₮)" });
  await calc.getByRole("checkbox", { name: /Цэцэг/ }).check();
  await calc.getByTestId("order-link").click();

  // Anonymous: log in first, keeping the selection in ?next=.
  // Generous timeout: on a fresh dev server the first visit compiles both the order and login pages.
  await expect(tab).toHaveURL(/\/login\?next=/, { timeout: 30_000 });
  const orderUrl = decodeURIComponent(new URL(tab.url()).searchParams.get("next")!);
  expect(orderUrl).toMatch(new RegExp(`^/b/${slug}/order\\?size=.+&opt=.+&opt=.+$`));
  await registerUser(tab, { name: "Сараа" });
  await tab.goto(orderUrl);

  // The form starts from what was picked in the calculator.
  const form = tab.getByTestId("order-form");
  await expect(form.getByRole("radio", { name: /2 кг/ })).toBeChecked();
  await expect(form.getByRole("checkbox", { name: /Цэцэг/ })).toBeChecked();
  await expect(form.getByTestId("quote-total")).toHaveText("100,000₮");

  // Too early: the browser blocks it, so check the server's answer by bypassing the date picker limit.
  const date = form.getByLabel("Огноо");
  const earliest = (await date.getAttribute("min"))!;
  await date.evaluate((el) => el.removeAttribute("min"));
  await date.fill(new Date().toISOString().slice(0, 10));
  await form.getByLabel("Тайлбар").fill("Ягаан өнгөтэй, «Төрсөн өдрийн мэнд Номин» гэж бичнэ.");
  await form.getByRole("button", { name: "Хүсэлт илгээх" }).click();
  await expect(form.getByTestId("form-error")).toContainText("амжихгүй");
  // What was typed survives the refusal.
  await expect(form.getByLabel("Тайлбар")).toHaveValue("Ягаан өнгөтэй, «Төрсөн өдрийн мэнд Номин» гэж бичнэ.");
  await expect(form.getByTestId("quote-total")).toHaveText("100,000₮");

  await form.getByLabel("Огноо").fill(earliest);
  await form.getByLabel("Төрөл (заавал биш)").selectOption({ label: "Төрсөн өдөр" });
  await form.getByLabel(/Загварын зураг/).setInputFiles({ name: "ref.jpg", mimeType: "image/jpeg", buffer: await photo() });
  await form.getByRole("button", { name: "Хүсэлт илгээх" }).click();

  await expect(tab).toHaveURL(/\/orders\/[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  const code = tab.url().split("/").at(-1)!;
  expect((await lastMessageTo("sms", baker.e164)).text).toContain(code);

  // Phone width: no sideways scrolling on the form.
  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto(orderUrl);
  await expect(tab.getByTestId("order-form")).toBeVisible();
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await client.close();
});

test("a тогооч cannot order from their own bakery", async ({ page }) => {
  await registerUser(page);
  const slug = await openBakery(page);
  await completeProfile(page);
  approveBakery(slug);
  seedExamplePricing(slug);
  await page.goto(`/b/${slug}/order`);
  await expect(page.getByTestId("order-unavailable")).toHaveText("Өөрийн бэйкериэс захиалах боломжгүй.");
});
