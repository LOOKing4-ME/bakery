import { seedCustomOrder } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastMessageTo } from "./outbox";

// SPEC-payments.md, P4: once the quote is accepted the customer asks for a QPay invoice for the deposit and sees
// what to pay with; the amount is the quote's; a reload shows the same invoice. P5: "Төлбөр шалгах" and a (memory) payment
// move the order to in_progress for both sides. (Memory gateway: no real QPay.)
test("the customer pays the deposit through a QPay invoice", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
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
  await panel.getByRole("button", { name: "Урьдчилгаа 47,500₮ төлөх" }).click();
  await expect(panel.getByTestId("invoice-amount")).toHaveText("47,500₮");
  await expect(panel.getByTestId("invoice-qr-text")).toContainText("memory:");
  const qr = await panel.getByTestId("invoice-qr-text").textContent();

  await tab.reload();
  await expect(tab.getByTestId("invoice-qr-text")).toHaveText(qr!);
  await tab.setViewportSize({ width: 375, height: 812 });
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await tab.getByTestId("payment-panel").screenshot({ path: info.outputPath("payment-panel.png") });
  await tab.setViewportSize({ width: 1280, height: 900 });

  // P5: nothing is paid until the gateway says so; then the order moves on and both sides hear about it.
  const panelNow = tab.getByTestId("payment-panel");
  await panelNow.getByRole("button", { name: "Төлбөр шалгах" }).click();
  await expect(panelNow.getByTestId("form-error")).toContainText("хараахан орж ирээгүй");
  await panelNow.getByRole("button", { name: /Төлсөн гэж дуурайх/ }).click();
  await expect(tab.getByTestId("order-status")).toHaveText("Урьдчилгаа төлөгдсөн — хийж байна");
  await expect(tab.getByTestId("payment-panel")).toHaveCount(0);
  expect((await lastMessageTo("sms", baker.e164)).text).toContain("47,500₮ орлоо");
  expect((await lastMessageTo("sms", customer.e164)).text).toContain("төлөгдлөө");

  await page.goto("/dashboard/orders?tab=making");
  await expect(page.getByTestId("order-row").filter({ hasText: code })).toBeVisible();
  await page.goto(`/dashboard/orders/${code}`);
  await expect(page.getByTestId("order-status")).toHaveText("Хийж байна");
  await client.close();
});
