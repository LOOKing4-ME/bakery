import { seedExamplePricing } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

// SPEC-notifications.md: notices are in the app, not SMS. The тогооч sees the bell count at the top of the home page
// (SPEC-design-v2.md moved it out of the bottom navigation),
// opens a notification and lands on the order; strangers get 404; phone width.
test("the тогооч gets in-app notifications and opens them from the bell", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  await registerUser(page);
  const slug = await openBakery(page, "Мэдэгдэл Бялуу");
  await completeProfile(page);
  approveBakery(slug); // "дэлгүүр нээгдлээ"
  seedExamplePricing(slug);

  const client = await newClient(browser);
  const tab = await client.newPage();
  await registerUser(tab, { name: "Сараа" });
  await tab.goto(`/b/${slug}`);
  const calc = tab.getByRole("region", { name: "Custom торт — үнийн тооцоолуур" });
  await calc.getByRole("radio", { name: /2 кг/ }).check();
  await calc.getByTestId("order-link").click();
  const form = tab.getByTestId("order-form");
  await form.getByLabel("Огноо").fill((await form.getByLabel("Огноо").getAttribute("min"))!);
  await form.getByRole("button", { name: "Хүсэлт илгээх" }).click();
  await expect(tab).toHaveURL(/\/orders\/[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  const code = tab.url().split("/").at(-1)!;

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const bell = page.getByTestId("nav-notifications");
  await expect(bell.getByTestId("unread-notifications")).toHaveText("2");
  await expect(page.getByTestId("nav-home")).toHaveAttribute("aria-current", "page");
  await page.getByRole("navigation", { name: "Үндсэн цэс" }).screenshot({ path: info.outputPath("bottom-nav.png") });

  await bell.click();
  await expect(page).toHaveURL(/\/notifications$/);
  const items = page.getByTestId("notification");
  await expect(items).toHaveCount(2);
  await expect(page.getByTestId("notification-day")).toHaveText(["Өнөөдөр"]);
  await expect(items.first()).toContainText(`Шинэ захиалгын хүсэлт ${code}`);
  await expect(items.last()).toContainText("нээгдлээ");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: info.outputPath("notifications.png"), fullPage: true });
  const firstHref = (await items.first().getAttribute("href"))!;

  await items.first().click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/orders/${code}$`));
  // On the тогооч's own pages the bar is theirs: Самбар, Захиалга, Чат, Профайл.
  await expect(page.getByTestId("nav-orders")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("nav-dashboard")).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("nav-notifications").getByTestId("unread-notifications")).toHaveText("1");

  // Someone else's notification does not exist for them.
  expect((await tab.goto(firstHref))!.status()).toBe(404);

  await page.goto("/notifications");
  await expect(page.getByTestId("notification").first()).toHaveAttribute("data-read", "true");
  await page.getByTestId("mark-all-read").click();
  await expect(page.getByTestId("mark-all-read")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByTestId("nav-notifications").getByTestId("unread-notifications")).toHaveCount(0);
  // Чат in the bar: every open order's chat, until cart-chat brings its own conversations.
  await page.getByTestId("nav-chat").click();
  await expect(page).toHaveURL(/\/chats$/);
  await page.getByTestId("chat-row").filter({ hasText: code }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/orders/${code}#chat$`));
  await client.close();
});
