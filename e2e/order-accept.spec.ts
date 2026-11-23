import type { Page } from "@playwright/test";
import { seedCustomOrder, sql } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

async function quote(page: Page, code: string, price: string, note = "") {
  await page.goto(`/dashboard/orders/${code}`);
  const form = page.getByTestId("quote-form");
  await form.getByLabel("Тортны үнэ (₮)").fill(price);
  if (note) await form.getByLabel(/Тайлбар/).fill(note);
  await form.getByRole("button", { name: /Санал илгээх|Саналаа шинэчлэх/ }).click();
  await expect(page.getByTestId("current-quote").getByTestId("quote-total")).toHaveText(`${Number(price).toLocaleString("en-US")}₮`);
}

// SPEC-custom-order.md, O6: only the latest quote can be accepted; accepting starts the 24-hour deposit window.
test("the customer accepts the latest quote and both sides wait for the deposit", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Зөвшөөрөх Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа" });
  const code = seedCustomOrder(slug, customer.e164, "ACPT-2345");

  await quote(page, code, "95000");
  await tab.goto(`/orders/${code}`);
  await expect(tab.getByTestId("quote-total")).toHaveText("95,000₮");

  // The тогооч re-quotes while the customer still looks at the old price: accepting it is refused.
  await quote(page, code, "100000", "Бичиг нэмсэн");
  await tab.getByRole("button", { name: "Саналыг зөвшөөрөх" }).click();
  await expect(tab.getByTestId("form-error")).toHaveText("Үнийн санал шинэчлэгдсэн, дахин харна уу.");
  await expect(tab.getByTestId("quote-total")).toHaveText("100,000₮");

  await tab.getByRole("button", { name: "Саналыг зөвшөөрөх" }).click();
  await expect(tab.getByTestId("order-status")).toHaveText("Урьдчилгаа хүлээж байна");
  await expect(tab.getByTestId("deposit-due")).toContainText("50,000₮");
  await expect(tab.getByTestId("deposit-left")).toHaveText(/^2[34] цаг \d+ мин$/);
  await expect(tab.getByTestId("accept-form")).toHaveCount(0);
  expect((await lastNotification(customer.e164)).text).toContain("50,000₮");
  expect((await lastNotification(baker.e164)).text).toContain("зөвшөөрлөө");

  await page.reload();
  await expect(page.getByTestId("order-status")).toHaveText("Урьдчилгаа хүлээж буй");
  await expect(page.getByTestId("deposit-due")).toBeVisible();
  await expect(page.getByTestId("quote-form")).toHaveCount(0);
  await page.goto("/dashboard/orders?tab=awaiting");
  await expect(page.getByTestId("order-row")).toContainText(code);

  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.reload();
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await client.close();
});

test("the customer cancels a request and the тогооч is told", async ({ page, browser }) => {
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Цуцлах Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab);
  const code = seedCustomOrder(slug, customer.e164, "CNCK-2345");

  await tab.goto(`/orders/${code}`);
  await tab.getByTestId("cancel-start").click();
  await tab.getByRole("button", { name: "Тийм, цуцлах" }).click();
  await expect(tab.getByTestId("order-status")).toHaveText("Цуцалсан");
  await expect(tab.getByTestId("cancel-start")).toHaveCount(0);
  expect((await lastNotification(baker.e164)).text).toContain(`${code} захиалгыг захиалагч цуцаллаа`);

  await page.goto(`/dashboard/orders/${code}`);
  await expect(page.getByTestId("order-status")).toHaveText("Цуцалсан");
  await expect(page.getByTestId("decline-form")).toHaveCount(0);
  await client.close();
});

// Site design: what the customer must do comes first; finished orders are on their own tab; the order shows its progress.
test("the order list puts the customer's turn first and keeps finished orders apart", async ({ page, browser }, info) => {
  await registerUser(page);
  const slug = await openBakery(page, "Жагсаалт Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  const client = await newClient(browser);
  const tab = await client.newPage();
  await tab.setViewportSize({ width: 375, height: 812 });
  const customer = await registerUser(tab);
  const waiting = seedCustomOrder(slug, customer.e164, "WATT-2345");
  const making = seedCustomOrder(slug, customer.e164, "MAKE-2345");
  const given = seedCustomOrder(slug, customer.e164, "GVEN-2345");
  sql(`UPDATE "Order" SET "status" = 'awaiting_deposit', "depositDueAt" = now() + interval '20 hours', "createdAt" = now() - interval '2 hours' WHERE "code" = '${waiting}'`);
  sql(`UPDATE "Order" SET "status" = 'in_progress' WHERE "code" = '${making}'`);
  sql(`UPDATE "Order" SET "status" = 'handed_over', "handedOverAt" = now(), "closedAt" = now() WHERE "code" = '${given}'`);

  await tab.goto("/orders");
  const rows = tab.getByTestId("order-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(waiting); // older, but it waits for the customer
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await tab.screenshot({ path: info.outputPath("orders.png") });

  await tab.getByTestId("tab-done").click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(given);
  await expect(rows).toContainText("Үнэлгээ өгөх");
  await rows.click();
  await expect(tab.getByTestId("order-step")).toHaveText("6/6 · Авсан");
  await expect(tab.getByTestId("review-form")).toBeVisible();

  await tab.goto(`/orders/${making}`);
  await expect(tab.getByTestId("order-step")).toHaveText("4/6 · Хийж байна");
  await expect(tab.getByTestId("main-action")).toHaveCount(0); // the тогооч's turn
  await tab.screenshot({ path: info.outputPath("order.png") });
  await client.close();
});
