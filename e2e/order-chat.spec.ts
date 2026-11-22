import sharp from "sharp";
import { seedCustomOrder } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastMessageTo } from "./outbox";

const photo = () => sharp({ create: { width: 200, height: 200, channels: 3, background: "#e76f51" } }).jpeg().toBuffer();

// SPEC-custom-order.md, O8: a chat on each order, with photos; unread counts on both sides; no SMS for messages.
test("the customer and the тогооч chat on an order and see what is unread", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Чат Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа" });
  const code = seedCustomOrder(slug, customer.e164, "CHTE-2345");
  const smsBefore = await lastMessageTo("sms", baker.e164).catch(() => null);

  await tab.goto(`/orders/${code}`);
  const chat = tab.getByTestId("chat-form");
  await chat.getByLabel("Мессеж").fill("Ийм загвартай болох уу?");
  await chat.getByLabel(/Зураг/).setInputFiles({ name: "idea.jpg", mimeType: "image/jpeg", buffer: await photo() });
  await chat.getByRole("button", { name: "Илгээх" }).click();
  await expect(tab.getByTestId("chat-message")).toHaveCount(1);
  await expect(tab.getByTestId("chat-message")).toContainText("Та");
  await expect(chat.getByLabel("Мессеж")).toHaveValue("");
  expect(await lastMessageTo("sms", baker.e164).catch(() => null)).toEqual(smsBefore);

  await page.goto("/dashboard");
  await expect(page.getByTestId("unread-total")).toHaveText("1 уншаагүй мессеж");
  await page.goto("/dashboard/orders");
  await expect(page.getByTestId("order-row").filter({ hasText: code }).getByTestId("unread")).toHaveText("1 шинэ мессеж");

  await page.goto(`/dashboard/orders/${code}`);
  const message = page.getByTestId("chat-message");
  await expect(message).toContainText("Сараа");
  await expect(message).toContainText("Ийм загвартай болох уу?");
  const src = (await message.getByRole("img").getAttribute("src"))!;
  expect((await page.request.get(src)).status()).toBe(200);
  expect((await client.request.get(src.replace("/orders/media/", "/media/"))).status()).toBe(404);
  const stranger = await newClient(browser);
  expect((await stranger.request.get(src)).status()).toBe(404);
  await stranger.close();

  await page.getByTestId("chat-form").getByLabel("Мессеж").fill("Болно, 2 давхар хийе.");
  await page.getByTestId("chat-form").getByRole("button", { name: "Илгээх" }).click();
  await expect(page.getByTestId("chat-message")).toHaveCount(2);
  await page.goto("/dashboard");
  await expect(page.getByTestId("unread-total")).toHaveCount(0);

  await tab.goto("/orders");
  await expect(tab.getByTestId("order-row").filter({ hasText: code }).getByTestId("unread")).toHaveText("1 шинэ мессеж");
  await tab.goto(`/orders/${code}`);
  await expect(tab.getByTestId("chat-message").last()).toContainText("Тогооч");
  await expect(tab.getByTestId("chat-message").last()).toContainText("2 давхар");
  await tab.goto("/orders");
  await expect(tab.getByTestId("unread")).toHaveCount(0);

  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto(`/orders/${code}`);
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await client.close();
});
