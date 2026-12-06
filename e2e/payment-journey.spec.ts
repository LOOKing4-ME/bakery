import { seedCustomOrder, sql } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, login, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

// SPEC-payments.md, the whole module (P4–P8, checked in P9): once the quote is accepted the customer asks for a QPay invoice for the deposit and sees
// what to pay with; the amount is the quote's; a reload shows the same invoice. P5: "Төлбөр шалгах" and a (memory) payment
// move the order to in_progress for both sides. P6: ready, the balance, handover. (Memory gateway: no real QPay.)
test("the customer pays the deposit and the balance through QPay; the тогооч hands it over and is paid out", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Төлбөр Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа" });
  const code = seedCustomOrder(slug, customer.e164, "PAYE-2345");

  await page.goto(`/dashboard/orders/${code}`);
  await page.getByTestId("quote-form").getByLabel("Тортны үнэ (₮)").fill("95000");
  await page.getByTestId("quote-form").getByRole("button", { name: /Санал илгээх/ }).click();
  await expect(page.getByTestId("current-quote").getByTestId("quote-total")).toHaveText("95,000₮");

  await tab.goto(`/orders/${code}`);
  await tab.getByRole("button", { name: "Саналыг зөвшөөрөх" }).click();
  await expect(tab.getByTestId("order-status")).toHaveText("Урьдчилгаа хүлээж байна");
  const panel = tab.getByTestId("payment-panel");
  const pay = tab.getByTestId("main-action").getByRole("button");
  await expect(pay).toHaveText("Урьдчилгаа төлөх · 47,500₮");
  await pay.click(); // opens the sheet and asks for the invoice
  await expect(panel.getByTestId("invoice-amount")).toHaveText("47,500₮");
  await expect(panel.getByTestId("invoice-qr-text")).toContainText("memory:");
  const qr = await panel.getByTestId("invoice-qr-text").textContent();

  await tab.reload();
  await expect(panel).toBeHidden();
  await pay.click();
  await expect(tab.getByTestId("invoice-qr-text")).toHaveText(qr!);
  await tab.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(pay).toBeFocused();
  await pay.click();
  await tab.setViewportSize({ width: 375, height: 812 });
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await tab.screenshot({ path: info.outputPath("payment-panel.png") });
  await tab.setViewportSize({ width: 1280, height: 900 });

  // P5: nothing is paid until the gateway says so; then the order moves on and both sides hear about it.
  const panelNow = tab.getByTestId("payment-panel");
  await panelNow.getByRole("button", { name: "Төлбөр шалгах" }).click();
  await expect(panelNow.getByTestId("form-error")).toContainText("хараахан орж ирээгүй");
  await panelNow.getByRole("button", { name: /Төлсөн гэж дуурайх/ }).click();
  await expect(tab.getByTestId("order-status")).toHaveText("Урьдчилгаа төлөгдсөн — хийж байна");
  await expect(tab.getByTestId("payment-panel")).toHaveCount(0);
  const paidScreen = tab.getByTestId("paid-screen");
  await expect(paidScreen).toContainText("47,500₮");
  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.screenshot({ path: info.outputPath("paid.png") });
  await paidScreen.getByRole("button", { name: "Захиалга руу буцах" }).click();
  await expect(paidScreen).toHaveCount(0);
  await tab.reload();
  await expect(paidScreen).toHaveCount(0); // only right after paying
  expect((await lastNotification(baker.e164)).text).toContain("47,500₮ орлоо");
  expect((await lastNotification(customer.e164)).text).toContain("төлөгдлөө");

  await page.goto("/dashboard/orders?tab=making");
  await expect(page.getByTestId("order-row").filter({ hasText: code })).toBeVisible();
  await page.goto(`/dashboard/orders/${code}`);
  await expect(page.getByTestId("order-status")).toHaveText("Хийж байна");

  // P6: ready → the customer pays the balance online → the тогооч hands it over.
  await page.getByTestId("mark-ready-form").getByRole("button", { name: "Бэлэн болсон" }).click();
  await expect(page.getByTestId("balance-waiting")).toContainText("47,500₮");
  expect((await lastNotification(customer.e164)).text).toContain("Үлдэгдэл 47,500₮");
  await tab.goto(`/orders/${code}`);
  await expect(tab.getByTestId("order-status")).toHaveText("Бэлэн — үлдэгдлээ төлнө үү");
  const balance = tab.getByTestId("payment-panel");
  await pay.click();
  await expect(balance.getByTestId("invoice-qr-text")).toBeVisible();
  // Paid in another window (as with a bank app); coming back, this page notices by itself.
  const elsewhere = await client.newPage();
  await elsewhere.goto(`/orders/${code}`);
  await elsewhere.getByTestId("main-action").getByRole("button").click();
  await elsewhere.getByTestId("payment-panel").getByRole("button", { name: /Төлсөн гэж дуурайх/ }).click();
  await expect(elsewhere.getByTestId("paid-screen")).toBeVisible();
  await elsewhere.close();
  await tab.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(paidScreen).toContainText("бүрэн төлөгдлөө");
  await expect(tab.getByTestId("order-status")).toHaveText("Бэлэн — авахад бэлэн");
  await expect(tab.getByTestId("payment-history")).toContainText("Урьдчилгаа");
  await expect(tab.getByTestId("payment-history")).toContainText("Үлдэгдэл");
  await page.reload();
  await page.getByTestId("hand-over-start").click();
  await page.getByRole("button", { name: "Тийм, хүлээлгэж өгсөн" }).click();
  await expect(page.getByTestId("order-status")).toHaveText("Хүлээлгэж өгсөн");
  expect((await lastNotification(customer.e164)).text).toContain("хүлээлгэж өглөө");
  await page.goto("/dashboard/orders?tab=closed");
  await expect(page.getByTestId("order-row").filter({ hasText: code })).toBeVisible();

  // P8: 48 hours later the admin pays the тогооч out by hand and records it; the тогооч sees it.
  await page.goto("/dashboard/payouts");
  await expect(page.getByTestId("held")).toHaveText("95,000₮");
  sql(`UPDATE "Order" SET "handedOverAt" = now() - interval '49 hours' WHERE "code" = '${code}'`);
  const adminContext = await newClient(browser);
  const admin = await adminContext.newPage();
  await login(admin, "admin@test.example", "test-only-admin-password");
  await expect(admin).toHaveURL(/\/admin$/); // admins land on their dashboard
  await admin.goto("/admin");
  await admin.getByRole("navigation", { name: "Админ цэс" }).getByRole("link", { name: "Шилжүүлэг", exact: true }).click();
  const row = admin.getByTestId("payout-row").filter({ hasText: "Төлбөр Бялуу" });
  await expect(row.getByTestId("payable")).toHaveText("95,000₮");
  await expect(row).not.toContainText("5012345678");
  await row.getByTestId("reveal-account").click();
  await expect(row.getByTestId("revealed-account")).toBeVisible();
  await row.getByLabel("Гүйлгээний дугаар").fill("TX-E2E-1");
  await row.getByRole("button", { name: "Шилжүүлснийг бүртгэх" }).click();
  await expect(admin.getByTestId("payout-row").filter({ hasText: "Төлбөр Бялуу" })).toHaveCount(0);
  await adminContext.close();
  expect((await lastNotification(baker.e164)).text).toContain("95,000₮ шилжүүллээ");
  await page.reload();
  await expect(page.getByTestId("payable")).toHaveText("0₮");
  await expect(page.getByTestId("payout")).toContainText("TX-E2E-1");
  await client.close();
});
