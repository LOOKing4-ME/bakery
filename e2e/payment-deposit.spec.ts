import { seedCustomOrder } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

// SPEC-payments.md, P4: once the quote is accepted the customer asks for a QPay invoice for the deposit and sees
// what to pay with; the amount is the quote's; a reload shows the same invoice. (Memory gateway: no real QPay.)
test("the customer opens a QPay invoice for the deposit", async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  await registerUser(page);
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
  await client.close();
});
