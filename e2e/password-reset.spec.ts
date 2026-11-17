import { type Page, expect, test } from "@playwright/test";
import { lastMessageTo } from "./outbox";

async function register(page: Page, email: string) {
  await page.goto("/register");
  await page.getByLabel("Нэр").fill("Сэргээх Тест");
  await page.getByLabel("Имэйл").fill(email);
  await page.getByLabel("Нууц үг").fill("old-password-1");
  await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
  await expect(page.getByTestId("current-user")).toBeVisible();
}

test("reset by email link ends other sessions and the link works once", async ({ page, browser }) => {
  const email = `reset-${Date.now()}@example.mn`;
  await register(page, email); // this tab stays signed in with the old password

  const other = await browser.newContext();
  const tab = await other.newPage();
  await tab.goto("/login");
  await tab.getByRole("link", { name: "Нууц үгээ мартсан уу?" }).click();
  await expect(tab).toHaveURL("/forgot"); // both pages have an "Имэйл" field; wait for the right one
  await tab.getByLabel("Имэйл").fill(email);
  await tab.getByRole("button", { name: "Холбоос илгээх" }).click();
  await expect(tab.getByTestId("forgot-done")).toBeVisible();

  const mail = await lastMessageTo("email", email);
  const link = mail.text.match(/https?:\/\/\S+\/reset\?token=\S+/)?.[0];
  expect(link).toBeTruthy();
  const resetPath = new URL(link!).pathname + new URL(link!).search;

  await tab.goto(resetPath);
  await tab.getByLabel("Шинэ нууц үг").fill("new-password-1");
  await tab.getByRole("button", { name: "Нууц үг шинэчлэх" }).click();
  await expect(tab.getByTestId("reset-done")).toBeVisible();

  // The first browser's session was ended.
  await page.reload();
  await expect(page.getByRole("link", { name: "Нэвтрэх" })).toBeVisible();

  // New password works, old one does not.
  await tab.getByLabel("Имэйл").fill(email);
  await tab.getByLabel("Нууц үг").fill("old-password-1");
  await tab.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(tab.getByTestId("form-error")).toBeVisible();
  await tab.getByLabel("Нууц үг").fill("new-password-1");
  await tab.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(tab.getByTestId("current-user")).toHaveText("Сэргээх Тест");

  // Reusing the link fails.
  await tab.context().clearCookies();
  await tab.goto(resetPath);
  await tab.getByLabel("Шинэ нууц үг").fill("another-password-1");
  await tab.getByRole("button", { name: "Нууц үг шинэчлэх" }).click();
  await expect(tab.getByTestId("form-error")).toContainText("хүчингүй");

  await other.close();
});

test("unknown email gets the same confirmation", async ({ page }) => {
  await page.goto("/forgot");
  await page.getByLabel("Имэйл").fill(`nobody-${Date.now()}@example.mn`);
  await page.getByRole("button", { name: "Холбоос илгээх" }).click();
  await expect(page.getByTestId("forgot-done")).toBeVisible();
});
