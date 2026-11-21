import type { Page } from "@playwright/test";
import { seedCustomOrder } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastMessageTo } from "./outbox";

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
  expect((await lastMessageTo("sms", customer.e164)).text).toContain("50,000₮");
  expect((await lastMessageTo("sms", baker.e164)).text).toContain("зөвшөөрлөө");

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
  expect((await lastMessageTo("sms", baker.e164)).text).toContain(`${code} захиалгыг захиалагч цуцаллаа`);

  await page.goto(`/dashboard/orders/${code}`);
  await expect(page.getByTestId("order-status")).toHaveText("Хэрэглэгч цуцалсан");
  await expect(page.getByTestId("decline-form")).toHaveCount(0);
  await client.close();
});
