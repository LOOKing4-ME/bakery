import { expect, test } from "@playwright/test";
import { registerUser } from "./helpers";

test("anonymous visitors are sent to login and returned afterwards", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL("/login?next=%2Fadmin");

  // The seeded admin has an email and no phone.
  await page.getByLabel("Утас эсвэл имэйл").fill("admin@test.example");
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

test("customers get 403 on admin pages and are sent to open a bakery from the dashboard", async ({ page }) => {
  await registerUser(page, { name: "Энгийн Хэрэглэгч" });

  const admin = await page.goto("/admin");
  expect(admin?.status()).toBe(403);
  await expect(page.getByRole("heading", { name: "Хандах эрхгүй байна" })).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL("/dashboard/bakery/new");
});
