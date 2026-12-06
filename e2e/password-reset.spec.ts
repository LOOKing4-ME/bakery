import { expect, newClient, test } from "./fixtures";
import { sql } from "./db";
import { freshPhone, login, registerUser, smsCode } from "./helpers";
import { lastMessageTo } from "./outbox";

test("reset by SMS code ends other sessions; new password works, old does not", async ({ page, browser }) => {
  const user = await registerUser(page, { password: "old-password-1" }); // this browser stays signed in
  // Registration just sent a code to this number; let the 60-second resend rule pass.
  sql(`UPDATE "Cooldown" SET "until" = now() - interval '1 second' WHERE "key" = 'otp:phone:${user.e164}';`);

  const other = await newClient(browser);
  const tab = await other.newPage();
  await tab.goto("/login");
  await tab.getByRole("link", { name: "Нууц үгээ мартсан уу?" }).click();
  await expect(tab).toHaveURL("/forgot");
  await tab.getByLabel("Утасны дугаар").fill(user.local);
  await tab.getByRole("button", { name: "Код авах" }).click();
  await expect(tab.getByTestId("forgot-sent")).toBeVisible();

  // The registration SMS went to the same number; wait for the reset one.
  await expect.poll(async () => (await lastMessageTo("sms", user.e164)).text).toContain("Нууц үг сэргээх код");
  const code = await smsCode(user.e164);
  await tab.getByLabel("Код").fill(code);
  await tab.getByLabel("Шинэ нууц үг").fill("new-password-1");
  await tab.getByRole("button", { name: "Нууц үг шинэчлэх" }).click();
  await expect(tab.getByTestId("reset-done")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("link", { name: "Нэвтрэх" })).toBeVisible();

  await login(tab, user.local, "old-password-1");
  await expect(tab.getByTestId("form-error")).toBeVisible();
  await login(tab, user.local, "new-password-1");
  await expect(tab.getByTestId("current-user")).toHaveText(user.name);

  await other.close();
});

test("unknown number gets the same answer", async ({ page }) => {
  await page.goto("/forgot");
  await page.getByLabel("Утасны дугаар").fill(freshPhone().local);
  await page.getByRole("button", { name: "Код авах" }).click();
  await expect(page.getByTestId("forgot-sent")).toContainText("Хэрэв энэ дугаараар бүртгэл байгаа бол");
});
