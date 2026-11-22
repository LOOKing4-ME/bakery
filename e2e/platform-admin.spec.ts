import sharp from "sharp";
import { seedCustomOrder, sql } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

const photo = () => sharp({ create: { width: 200, height: 200, channels: 3, background: "#9b2226" } }).jpeg().toBuffer();

// SPEC-platform-admin.md: within 48 hours of handover the customer reports a problem; the тогооч is told and sees it.
test("the customer reports a problem with a handed-over order", async ({ page, browser }, info) => {
  test.setTimeout(150_000);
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
  await client.close();
});
