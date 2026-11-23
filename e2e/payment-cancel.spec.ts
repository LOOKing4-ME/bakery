import type { Page } from "@playwright/test";
import { seedCustomOrder } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

// SPEC-payments.md, P7: after the deposit is paid the тогооч may cancel (everything goes back), or the customer may
// cancel while it is being made (the deposit stays with the тогооч, after a clear warning). Memory gateway.
async function quoteAcceptPay(baker: Page, customer: Page, code: string) {
  await baker.goto(`/dashboard/orders/${code}`);
  await baker.getByTestId("quote-form").getByLabel("Тортны үнэ (₮)").fill("95000");
  await baker.getByTestId("quote-form").getByRole("button", { name: /Санал илгээх/ }).click();
  await expect(baker.getByTestId("current-quote").getByTestId("quote-total")).toHaveText("95,000₮");
  await customer.goto(`/orders/${code}`);
  await customer.getByRole("button", { name: "Саналыг зөвшөөрөх" }).click();
  const panel = customer.getByTestId("payment-panel");
  await customer.getByTestId("main-action").getByRole("button", { name: /Урьдчилгаа төлөх/ }).click();
  await panel.getByRole("button", { name: /Төлсөн гэж дуурайх/ }).click();
  await expect(customer.getByTestId("order-status")).toHaveText("Урьдчилгаа төлөгдсөн — хийж байна");
  await customer.getByTestId("paid-screen").getByRole("button", { name: "Захиалга руу буцах" }).click();
}

test("after the deposit: the тогооч cancels and refunds; the customer cancels and keeps nothing", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Цуцлах Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа" });

  // The тогооч cancels: a reason, a warning, everything back.
  const first = seedCustomOrder(slug, customer.e164, "CNCX-2345");
  await quoteAcceptPay(page, tab, first);
  await page.goto(`/dashboard/orders/${first}`);
  await page.getByTestId("baker-cancel-start").click();
  const form = page.getByTestId("baker-cancel-form");
  await expect(form).toContainText("47,500₮ бүгд буцаагдана");
  await form.getByLabel(/Шалтгаан/).fill("Тоног төхөөрөмж эвдэрсэн");
  await form.getByRole("button", { name: "Цуцалж, 47,500₮ буцаах" }).click();
  await expect(page.getByTestId("order-status")).toHaveText("Цуцалсан");
  expect((await lastNotification(customer.e164)).text).toContain("47,500₮-ийг буцаана");
  await tab.goto(`/orders/${first}`);
  await expect(tab.getByTestId("order-status")).toHaveText("Цуцалсан");
  await expect(tab.getByTestId("closed-reason")).toContainText("Тоног төхөөрөмж эвдэрсэн");
  await expect(tab.getByTestId("payment-history")).toContainText("буцаасан");

  // The customer cancels while it is being made: warned that the deposit stays.
  const second = seedCustomOrder(slug, customer.e164, "CNCM-2345");
  await quoteAcceptPay(page, tab, second);
  await tab.getByTestId("cancel-paid-start").click();
  await expect(tab.getByTestId("cancel-paid-form")).toContainText("47,500₮ буцаагдахгүй");
  await tab.getByRole("button", { name: "Тийм, цуцлах" }).click();
  await expect(tab.getByTestId("order-status")).toHaveText("Цуцалсан");
  expect((await lastNotification(baker.e164)).text).toContain("47,500₮ танд үлдэнэ");
  await client.close();
});
