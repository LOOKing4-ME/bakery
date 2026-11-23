import { expect, test } from "./fixtures";
import { freshPhone, login, registerUser, smsCode, wrongCode } from "./helpers";

test("register with an SMS code, then log in with phone or email and the password", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.mn`;
  const phone = freshPhone();

  await page.goto("/register");
  await page.getByLabel("Нэр").fill("Тест Хэрэглэгч");
  await page.getByLabel("Утасны дугаар").fill(`${phone.local.slice(0, 4)} ${phone.local.slice(4)}`);
  await page.getByLabel("Нууц үг").fill("password123");
  await page.getByLabel("Имэйл (заавал биш)").fill(email.toUpperCase());
  await page.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await expect(page.getByTestId("otp-phone")).toHaveText(phone.e164);

  const code = await smsCode(phone.e164);
  await page.getByLabel("Код").fill(wrongCode(code));
  await page.getByRole("button", { name: "Баталгаажуулах" }).click();
  await expect(page.getByTestId("form-error")).toContainText("Код буруу");

  await page.getByLabel("Код").fill(code);
  await page.getByRole("button", { name: "Баталгаажуулах" }).click();
  await expect(page.getByTestId("current-user")).toHaveText("Тест Хэрэглэгч");

  const cookie = (await page.context().cookies()).find((c) => c.name === "session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");

  for (const identifier of [phone.local, email]) {
    await page.getByRole("button", { name: "Гарах" }).click();
    await expect(page.getByRole("link", { name: "Нэвтрэх" })).toBeVisible();
    await login(page, identifier, "password123");
    await expect(page.getByTestId("current-user")).toHaveText("Тест Хэрэглэгч");
  }
});

test("wrong password shows an error and keeps the identifier", async ({ page }) => {
  const user = await registerUser(page);
  await page.getByRole("button", { name: "Гарах" }).click();
  await expect(page.getByRole("link", { name: "Нэвтрэх" })).toBeVisible(); // logout finished
  await login(page, user.local, "wrong-password");
  await expect(page.getByTestId("form-error")).toHaveText("Утас/имэйл эсвэл нууц үг буруу байна.");
  await expect(page.getByLabel("Утас эсвэл имэйл")).toHaveValue(user.local);
});

test("an already registered phone is refused before any code is sent", async ({ page }) => {
  const user = await registerUser(page);
  await page.context().clearCookies();
  await page.goto("/register");
  await page.getByLabel("Нэр").fill("Давхар");
  await page.getByLabel("Утасны дугаар").fill(user.e164);
  await page.getByLabel("Нууц үг").fill("password123");
  await page.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await expect(page.getByTestId("form-error")).toContainText("аль хэдийн үүссэн");
  await expect(page.getByLabel("Нэр")).toHaveValue("Давхар");
});

test("registration ignores an external next path", async ({ page }) => {
  const phone = freshPhone();
  await page.goto("/register?next=//evil.example");
  await page.getByLabel("Нэр").fill("Next Test");
  await page.getByLabel("Утасны дугаар").fill(phone.local);
  await page.getByLabel("Нууц үг").fill("password123");
  await page.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  // Wait for the code step to settle (as registerUser does) so the typed code is not lost.
  await expect(page.getByTestId("otp-phone")).toHaveText(phone.e164);
  const code = page.getByLabel("Код");
  await code.fill(await smsCode(phone.e164));
  await expect(code).not.toHaveValue("");
  await page.getByRole("button", { name: "Баталгаажуулах" }).click();
  await expect(page).toHaveURL("/");
});

test("the sign-in pages fit a phone", async ({ page }, info) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of ["login", "register", "forgot"]) {
    await page.goto(`/${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.screenshot({ path: info.outputPath(`${path}.png`) });
  }
});
