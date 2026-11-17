import { expect, test } from "@playwright/test";

const uniqueEmail = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.mn`;

test("register, log out, log back in", async ({ page }) => {
  const email = uniqueEmail();

  await page.goto("/register");
  await page.getByLabel("Нэр").fill("Тест Хэрэглэгч");
  await page.getByLabel("Имэйл").fill(email.toUpperCase());
  await page.getByLabel("Нууц үг").fill("password123");
  await page.getByRole("button", { name: "Бүртгүүлэх" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("current-user")).toHaveText("Тест Хэрэглэгч");

  const cookie = (await page.context().cookies()).find((c) => c.name === "session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");

  await page.getByRole("button", { name: "Гарах" }).click();
  await expect(page.getByRole("link", { name: "Нэвтрэх" })).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Имэйл").fill(email);
  await page.getByLabel("Нууц үг").fill("wrong-password");
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page.getByTestId("form-error")).toHaveText("Имэйл эсвэл нууц үг буруу байна.");

  await page.getByLabel("Нууц үг").fill("password123");
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page.getByTestId("current-user")).toHaveText("Тест Хэрэглэгч");
});

test("duplicate email shows an error and keeps the typed values", async ({ page }) => {
  const email = uniqueEmail();
  for (let i = 0; i < 2; i++) {
    await page.context().clearCookies();
    await page.goto("/register");
    await page.getByLabel("Нэр").fill("Давхар");
    await page.getByLabel("Имэйл").fill(email);
    await page.getByLabel("Нууц үг").fill("password123");
    await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
  }
  await expect(page.getByTestId("form-error")).toContainText("аль хэдийн үүссэн");
  await expect(page.getByLabel("Имэйл")).toHaveValue(email);
});

test("registration ignores an external next path", async ({ page }) => {
  const email = uniqueEmail();
  await page.goto("/register?next=//evil.example");
  await page.getByLabel("Нэр").fill("Next Test");
  await page.getByLabel("Имэйл").fill(email);
  await page.getByLabel("Нууц үг").fill("password123");
  await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
  await expect(page).toHaveURL("/");
});
