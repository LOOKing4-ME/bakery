import sharp from "sharp";
import { seedCustomOrder, sql } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, login, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

const photo = () => sharp({ create: { width: 200, height: 200, channels: 3, background: "#9b2226" } }).jpeg().toBuffer();

// SPEC-platform-admin.md: within 48 hours of handover the customer reports a problem; the тогооч is told and sees it.
test("the customer reports a problem; an admin refunds part of it and records the transfer", async ({ page, browser }, info) => {
  test.setTimeout(200_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Маргаан Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа" });
  const code = seedCustomOrder(slug, customer.e164, "DSPE-2345");
  sql(`UPDATE "Order" SET "status" = 'handed_over', "handedOverAt" = now() - interval '2 hours', "closedAt" = now() WHERE "code" = '${code}'`);

  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto(`/orders/${code}`);
  await tab.getByTestId("dispute-start").click();
  const form = tab.getByTestId("dispute-form");
  await form.getByLabel("Юу болсон бэ?").fill("Торт хагарсан, чимэглэл унасан ирсэн");
  await form.getByLabel(/Зураг/).setInputFiles({ name: "broken.jpg", mimeType: "image/jpeg", buffer: await photo() });
  await form.getByRole("button", { name: "Илгээх" }).click();
  const status = tab.getByTestId("dispute-status");
  await expect(status).toContainText("админ шалгаж байна");
  await expect(status).toContainText("Торт хагарсан");
  await expect(tab.getByTestId("dispute-start")).toHaveCount(0);
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await status.screenshot({ path: info.outputPath("dispute-status.png") });

  expect((await lastNotification(baker.e164)).text).toContain(`${code} захиалгад захиалагч асуудал мэдэгдлээ`);
  await page.goto(`/dashboard/orders/${code}`);
  await expect(page.getByTestId("dispute-status")).toContainText("мөнгө танд шилжихгүй");

  // A3: an admin reads the dispute (chat and photo), refunds part of it, then records the bank transfer.
  sql(`
    INSERT INTO "Invoice" ("id","orderId","purpose","amount","qpayInvoiceId","status","expiresAt","qrText","links")
      VALUES ('e2e-inv-${code}', (SELECT "id" FROM "Order" WHERE "code" = '${code}'), 'deposit', 50000, 'e2e-q-${code}', 'paid', now(), '', '[]');
    INSERT INTO "Payment" ("id","invoiceId","qpayPaymentId","amount","paidAt")
      VALUES ('e2e-pay-${code}', 'e2e-inv-${code}', 'e2e-qp-${code}', 50000, now());
    INSERT INTO "LedgerEntry" ("id","bakeryId","orderId","type","amount","paymentId")
      SELECT 'e2e-le-${code}', "bakeryId", "id", 'deposit', 50000, 'e2e-pay-${code}' FROM "Order" WHERE "code" = '${code}';
  `);
  const adminContext = await newClient(browser);
  const admin = await adminContext.newPage();
  await login(admin, "admin@test.example", "test-only-admin-password");
  await expect(admin).toHaveURL(/\/admin$/); // admins land on their dashboard
  await admin.goto("/admin");
  await admin.getByRole("navigation", { name: "Админ цэс" }).getByRole("link", { name: "Маргаан", exact: true }).click();
  await admin.getByTestId("dispute-row").filter({ hasText: code }).click();
  await expect(admin.getByTestId("paid")).toHaveText("50,000₮");
  await expect(admin.getByTestId("dispute-photos").getByRole("img")).toHaveJSProperty("complete", true);
  const resolve = admin.getByTestId("resolve-form");
  await resolve.getByLabel(/Хэсэгчлэн буцаах/).check();
  await resolve.getByLabel(/Буцаах дүн/).fill("20000");
  await resolve.getByLabel(/Шалтгаан/).fill("Чимэглэл гэмтсэн нь зураг дээр тод");
  await resolve.getByRole("button", { name: "Шийдвэр гаргах" }).click();
  await expect(admin.getByTestId("dispute-status")).toContainText("хэсэгчилсэн буцаалт");
  expect((await lastNotification(customer.e164)).text).toContain("20,000₮-ийг буцаана");
  expect((await lastNotification(baker.e164)).text).toContain("үлдсэн нь танд шилжинэ");

  await admin.goto("/admin/refunds");
  const row = admin.getByTestId("refund-row").filter({ hasText: code });
  await expect(row).toContainText("20,000₮");
  await row.getByLabel("Гүйлгээний дугаар").fill("TX-REFUND-1");
  await row.getByRole("button", { name: "Гараар буцаасан" }).click();
  await expect(admin.getByTestId("refund-row").filter({ hasText: code })).toHaveCount(0);

  // A4: the admin finds the order by its code (typed loosely) and sees its money; the chat only via the dispute.
  await admin.setViewportSize({ width: 375, height: 812 });
  await admin.goto("/admin");
  await admin.getByTestId("nav-orders").click(); // on a phone the admin's bottom bar
  await expect(admin).toHaveURL(/\/admin\/orders$/);
  await admin.getByLabel("Захиалгын код").fill(code.toLowerCase().replace("-", ""));
  await admin.getByRole("button", { name: "Хайх" }).click();
  await admin.getByTestId("admin-order-row").filter({ hasText: code }).click();
  await expect(admin.getByTestId("admin-order-status")).toHaveText("Хүлээлгэж өгсөн");
  await expect(admin.getByTestId("admin-order-payments")).toContainText("буцаалт 20,000₮ (буцаасан");
  await expect(admin.getByTestId("admin-order-payments")).toContainText("TX-REFUND-1");
  await expect(admin.getByTestId("admin-order-dispute")).toContainText("Маргаан ба чат");
  expect(await admin.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await adminContext.close();
  expect((await lastNotification(customer.e164)).text).toContain("TX-REFUND-1");
  await tab.reload();
  await expect(tab.getByTestId("dispute-status")).toContainText("Чимэглэл гэмтсэн");
  await client.close();
});
