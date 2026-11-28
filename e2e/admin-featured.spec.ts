import { seedOpenBakery, sql } from "./db";
import { expect, test } from "./fixtures";
import { login } from "./helpers";

// SPEC-design-v2.md: the admin picks the home page's "Санал болгож буй" bakeries and their order; every press is
// saved at once. Others get no access.
test("an admin adds, orders and removes the home page's recommended bakeries", async ({ page }, info) => {
  sql(`DELETE FROM "FeaturedBakery";`); // shared table: start empty
  const tag = Date.now().toString(36);
  const [first, second] = [`Санал А ${tag}`, `Санал Б ${tag}`];
  seedOpenBakery(first);
  seedOpenBakery(second);

  await login(page, "admin@test.example", "test-only-admin-password");
  await expect(page).toHaveURL(/\/admin$/); // admins land on their dashboard
  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Админ цэс" }).getByRole("link", { name: "Санал болгож буй", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/featured$/);
  await expect(page.getByTestId("featured-count")).toHaveText("0 / 8");

  // Desktop: the search sits beside the list.
  await page.setViewportSize({ width: 1280, height: 900 });
  const add = page.getByRole("region", { name: "Бэйкери нэмэх" });
  await add.getByLabel("Бэйкери хайх").fill(tag);
  await add.getByLabel("Бэйкери хайх").press("Enter");
  await expect(add.getByTestId("featurable-row")).toHaveCount(2);
  await add.getByRole("button", { name: `${second}: нэмэх` }).click();
  await expect(page.getByTestId("featured-count")).toHaveText("1 / 8");
  await add.getByRole("button", { name: `${first}: нэмэх` }).click();
  await expect(page.getByTestId("featured-count")).toHaveText("2 / 8");
  const rows = page.getByTestId("featured-row");
  await expect(rows).toHaveText([new RegExp(second), new RegExp(first)]);
  await page.screenshot({ path: info.outputPath("featured-desktop.png"), fullPage: true });

  await page.getByRole("button", { name: `${first}: дээш` }).click();
  await expect(rows).toHaveText([new RegExp(first), new RegExp(second)]);
  await expect(page.getByRole("button", { name: `${first}: дээш` })).toBeDisabled();

  // Phone: the same list, the search in a sheet.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: `${second}: хасах` }).click();
  await expect(page.getByTestId("featured-count")).toHaveText("1 / 8");
  await page.getByRole("button", { name: "+ Бэйкери нэмэх" }).click();
  const sheet = page.getByRole("dialog", { name: "Бэйкери нэмэх" });
  await expect(sheet.getByRole("button", { name: `${second}: нэмэх` })).toBeVisible();
  // Polled: right after the resize the page may still be laid out for the wider window.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: info.outputPath("featured-phone-sheet.png") });
});

test("only admins reach the recommended bakeries page", async ({ page }) => {
  expect((await page.goto("/admin/featured"))!.url()).toMatch(/\/login/);
});
