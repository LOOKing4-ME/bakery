import { seedCustomOrder } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastMessageTo } from "./outbox";

// SPEC-custom-order.md, O5: the тогооч finds the request in the inbox, quotes a different price with a
// note, re-quotes, and the customer sees the current quote; another тогооч cannot open it.
test("a тогооч quotes a request from the inbox and the customer sees it", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await registerUser(page);
  const slug = await openBakery(page, "Саналын Бялуу");
  await completeProfile(page);
  approveBakery(slug);

  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа" });
  const code = seedCustomOrder(slug, customer.e164, "QVTE-2345");

  // Dashboard → inbox → the new request.
  await page.goto("/dashboard");
  await expect(page.getByTestId("new-orders")).toContainText("1 шинэ");
  await page.getByRole("link", { name: /Нээх/ }).click();
  await expect(page.getByTestId("tab-new")).toContainText("1");
  await page.getByTestId("order-row").click();
  await expect(page).toHaveURL(`/dashboard/orders/${code}`);
  const order = page.getByTestId("baker-order");
  await expect(order.getByTestId("estimate")).toContainText("95,000₮");
  await expect(order.getByTestId("order-note")).toHaveText("Ягаан өнгөтэй");

  // A different price needs a note; the preview shows the 50% deposit.
  const form = order.getByTestId("quote-form");
  await form.getByLabel("Тортны үнэ (₮)").fill("110000");
  await expect(form.getByTestId("quote-preview")).toContainText("55,000₮");
  await form.getByRole("button", { name: "Санал илгээх" }).click();
  // The browser asks for the note first (required); bypass it to see the server's answer too.
  await form.getByLabel(/Тайлбар/).evaluate((el) => el.removeAttribute("required"));
  await form.getByRole("button", { name: "Санал илгээх" }).click();
  await expect(form.getByTestId("form-error")).toContainText("тайлбарт");
  await expect(form.getByLabel("Тортны үнэ (₮)")).toHaveValue("110000");
  await form.getByLabel(/Тайлбар/).fill("Гурван давхар болгоно");
  await form.getByRole("button", { name: "Санал илгээх" }).click();
  await expect(order.getByTestId("current-quote").getByTestId("quote-total")).toHaveText("110,000₮");
  await expect(order.getByTestId("order-status")).toHaveText("Санал илгээсэн");
  expect((await lastMessageTo("sms", customer.e164)).text).toContain("110,000₮");

  // Re-quote before the customer accepts.
  await form.getByLabel("Тортны үнэ (₮)").fill("105000");
  await form.getByLabel(/Тайлбар/).fill("Нэг давхрыг багасгав");
  await form.getByRole("button", { name: "Саналаа шинэчлэх" }).click();
  await expect(order.getByTestId("current-quote").getByTestId("quote-total")).toHaveText("105,000₮");
  await expect(order.getByTestId("order-history")).toContainText("Үнийн санал шинэчилсэн");
  expect((await lastMessageTo("sms", customer.e164)).text).toContain("шинэчилсэн");

  // The customer sees only the current quote.
  await tab.goto(`/orders/${code}`);
  await expect(tab.getByTestId("order-status")).toHaveText("Үнийн санал ирсэн");
  const quote = tab.getByTestId("current-quote");
  await expect(quote.getByTestId("quote-total")).toHaveText("105,000₮");
  await expect(quote.getByTestId("quote-deposit")).toHaveText("52,500₮");
  await expect(quote.getByTestId("quote-note")).toHaveText("Нэг давхрыг багасгав");
  // …and cannot open the тогооч page (a customer has no baker role: 403 for the whole area).
  expect((await tab.goto(`/dashboard/orders/${code}`))!.status()).toBe(403);

  // Another тогооч: 404, and the order is not in their inbox.
  const rival = await newClient(browser);
  const rivalTab = await rival.newPage();
  await registerUser(rivalTab);
  await openBakery(rivalTab, "Өрсөлдөгч");
  expect((await rivalTab.goto(`/dashboard/orders/${code}`))!.status()).toBe(404);
  await rivalTab.goto("/dashboard/orders?tab=quoted");
  await expect(rivalTab.getByTestId("no-orders")).toBeVisible();
  await rival.close();

  // Phone width.
  await page.setViewportSize({ width: 375, height: 812 });
  for (const url of ["/dashboard/orders?tab=quoted", `/dashboard/orders/${code}`]) {
    await page.goto(url);
    await expect(page.locator("h1")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  }
  await client.close();
});

test("a тогооч declines a request with a reason the customer gets", async ({ page, browser }) => {
  await registerUser(page);
  const slug = await openBakery(page, "Татгалзах Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab);
  const code = seedCustomOrder(slug, customer.e164, "DKCN-2345");

  await page.goto(`/dashboard/orders/${code}`);
  const decline = page.getByTestId("decline-form");
  await decline.getByLabel("Татгалзах шалтгаан").fill("Тэр өдөр захиалга дүүрсэн");
  await decline.getByRole("button", { name: "Татгалзах" }).click();
  await expect(page.getByTestId("order-status")).toHaveText("Татгалзсан");
  await expect(page.getByTestId("quote-form")).toHaveCount(0);
  expect((await lastMessageTo("sms", customer.e164)).text).toContain("Тэр өдөр захиалга дүүрсэн");

  await tab.goto(`/orders/${code}`);
  await expect(tab.getByTestId("closed-reason")).toHaveText("Тэр өдөр захиалга дүүрсэн");
  await client.close();
});
