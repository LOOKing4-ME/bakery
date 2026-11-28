import sharp from "sharp";
import { seedExamplePricing, seedProducts } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

const photo = () => sharp({ create: { width: 240, height: 240, channels: 3, background: "#264653" } }).jpeg().toBuffer();

// SPEC-custom-order.md, the whole module in one go (O9): calculator → request with a photo → the тогооч's SMS and
// inbox → chat both ways → a quote at another price → accept → both wait for the deposit; then a product order the
// тогооч takes; strangers get 404; phone width.
test("custom-order journey: from the calculator to awaiting deposit, and a product order", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Аяллын Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedExamplePricing(slug);
  seedProducts(slug);

  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа" });

  // 1. Calculator → request with a photo.
  await tab.goto(`/b/${slug}`);
  const calc = tab.getByRole("region", { name: "Custom торт — үнийн тооцоолуур" });
  await calc.getByRole("radio", { name: /2 кг/ }).check();
  await calc.getByRole("checkbox", { name: /Цэцэг/ }).check();
  await calc.getByTestId("order-link").click();
  const form = tab.getByTestId("order-form");
  await expect(form.getByTestId("quote-total")).toHaveText("95,000₮");
  await form.getByLabel("Огноо").fill((await form.getByLabel("Огноо").getAttribute("min"))!);
  await form.getByLabel(/Загварын зураг/).setInputFiles({ name: "idea.jpg", mimeType: "image/jpeg", buffer: await photo() });
  await form.getByLabel("Тайлбар").fill("Цагаан, алтан чимэглэлтэй");
  await form.getByRole("button", { name: "Хүсэлт илгээх" }).click();
  await expect(tab).toHaveURL(/\/orders\/[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  const code = tab.url().split("/").at(-1)!;
  await expect(tab.getByTestId("order-status")).toHaveText("Үнийн санал хүлээж байна");

  // 2. The тогооч: SMS, dashboard, inbox.
  expect((await lastNotification(baker.e164)).text).toContain(code);
  await page.goto("/dashboard");
  await expect(page.getByTestId("new-orders")).toContainText("1 шинэ хүсэлт");
  await page.goto("/dashboard/orders");
  await page.getByTestId("order-row").filter({ hasText: code }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/orders/${code}$`));
  await expect(page.getByTestId("reference-images").getByRole("img")).toHaveJSProperty("complete", true);

  // 3. Chat both ways, with unread counts. The тогооч leaves the order first: an open order page refreshes its chat
  // every few seconds and so reads the message.
  await page.goto("/dashboard/orders");
  await tab.getByTestId("chat-form").getByLabel("Мессеж").fill("Хоёр давхар болгож болох уу?");
  await tab.getByTestId("chat-form").getByRole("button", { name: "Илгээх" }).click();
  await expect(tab.getByTestId("chat-message")).toHaveCount(1);
  await page.goto("/dashboard/orders");
  await expect(page.getByTestId("order-row").filter({ hasText: code }).getByTestId("unread")).toHaveText("1 шинэ мессеж");
  await page.goto(`/dashboard/orders/${code}`);
  await expect(page.getByTestId("chat-message")).toContainText("Хоёр давхар");
  await page.getByTestId("chat-form").getByLabel("Мессеж").fill("Болно, үнэ нь өөрчлөгдөнө.");
  await page.getByTestId("chat-form").getByRole("button", { name: "Илгээх" }).click();
  await expect(page.getByTestId("chat-message")).toHaveCount(2);

  // 4. A quote at another price needs a note.
  const quote = page.getByTestId("quote-form");
  await quote.getByLabel("Тортны үнэ (₮)").fill("120000");
  await quote.getByLabel(/Тайлбар/).fill("Хоёр давхар");
  await quote.getByRole("button", { name: /Санал илгээх/ }).click();
  await expect(page.getByTestId("current-quote").getByTestId("quote-total")).toHaveText("120,000₮");
  expect((await lastNotification(customer.e164)).text).toContain("120,000₮");

  // 5. The customer reads the reply, accepts; both sides wait for the deposit.
  await tab.goto("/orders");
  await expect(tab.getByTestId("order-row").filter({ hasText: code }).getByTestId("unread")).toHaveText("1 шинэ мессеж");
  await tab.goto(`/orders/${code}`);
  await expect(tab.getByTestId("chat-message").last()).toContainText("үнэ нь өөрчлөгдөнө");
  await expect(tab.getByTestId("quote-note")).toHaveText("Хоёр давхар");
  await tab.getByRole("button", { name: "Саналыг зөвшөөрөх" }).click();
  await expect(tab.getByTestId("order-status")).toHaveText("Урьдчилгаа хүлээж байна");
  await expect(tab.getByTestId("deposit-due")).toContainText("60,000₮");
  await page.reload();
  await expect(page.getByTestId("order-status")).toHaveText("Урьдчилгаа хүлээж буй");

  // 6. A product order the тогооч takes.
  await tab.goto(`/b/${slug}`);
  await tab.getByTestId("product-card").filter({ hasText: "Эклер" }).click();
  await tab.getByLabel("Эклер: тоо ширхэг").fill("10");
  await tab.getByRole("button", { name: /Сагсанд нэмэх/ }).click();
  await expect(tab.getByTestId("products-subtotal")).toHaveText("40,000₮");
  await tab.getByLabel("Огноо").fill((await tab.getByLabel("Огноо").getAttribute("min"))!);
  await tab.getByRole("button", { name: "Захиалга илгээх" }).click();
  await expect(tab.getByTestId("order-status")).toHaveText("Тогооч хүлээж авахыг хүлээж байна");
  const productCode = tab.url().split("/").at(-1)!;
  await page.goto(`/dashboard/orders/${productCode}`);
  await page.getByRole("button", { name: "Захиалгыг хүлээж авах" }).click();
  await expect(page.getByTestId("order-status")).toHaveText("Урьдчилгаа хүлээж буй");
  await tab.reload();
  await expect(tab.getByTestId("deposit-due")).toContainText("20,000₮");

  // 7. Strangers see nothing.
  const other = await newClient(browser);
  const otherTab = await other.newPage();
  await registerUser(otherTab);
  for (const c of [code, productCode]) expect((await otherTab.goto(`/orders/${c}`))!.status()).toBe(404);
  await other.close();

  // 8. Phone width on both sides.
  for (const [p, url] of [
    [tab, `/orders/${code}`],
    [page, `/dashboard/orders/${code}`],
  ] as const) {
    await p.setViewportSize({ width: 375, height: 812 });
    await p.goto(url);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  }
  await client.close();
});
