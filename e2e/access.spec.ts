import { type Page, expect, test } from "@playwright/test";

async function register(page: Page) {
  await page.goto("/register");
  await page.getByLabel("Нэр").fill("Энгийн Хэрэглэгч");
  await page.getByLabel("Имэйл").fill(`access-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.mn`);
  await page.getByLabel("Нууц үг").fill("password123");
  await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
  await expect(page.getByTestId("current-user")).toBeVisible();
}

test("anonymous visitors are sent to login and returned afterwards", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL("/login?next=%2Fadmin");

  await page.getByLabel("Имэйл").fill("admin@test.example");
  await page.getByLabel("Нууц үг").fill("test-only-admin-password");
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page).toHaveURL("/admin");
  await expect(page.getByTestId("admin-greeting")).toBeVisible();
});

test("a stale session cookie is treated as signed out", async ({ page, context }) => {
  await context.addCookies([{ name: "session", value: "bogus", url: "http://localhost:3100" }]);
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/login?next=%2Fdashboard");
});

test("customers get 403 on admin and baker pages", async ({ page }) => {
  await register(page);

  const admin = await page.goto("/admin");
  expect(admin?.status()).toBe(403);
  await expect(page.getByRole("heading", { name: "Хандах эрхгүй байна" })).toBeVisible();

  const dashboard = await page.goto("/dashboard");
  expect(dashboard?.status()).toBe(403);
});
