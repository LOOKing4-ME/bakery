import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, login, openBakery, registerUser } from "./helpers";

test("the admin finds new bakeries in the review queue, by search and by status", async ({ page, browser }) => {
  const name = `Дараалал ${Date.now().toString(36)}`;
  await registerUser(page);
  const slug = await openBakery(page, name);
  await completeProfile(page);

  const adminContext = await newClient(browser);
  const admin = await adminContext.newPage();
  await login(admin, "admin@test.example", "test-only-admin-password");
  await expect(admin).toHaveURL(/\/admin$/); // admins land on their dashboard
  await admin.goto("/admin/bakeries");

  // Review tab is the default and lists the pending bakery.
  await expect(admin.getByTestId("tab-review")).toHaveAttribute("aria-current", "page");
  const row = admin.getByTestId("admin-row").filter({ hasText: name });
  await expect(row).toContainText("Шалгагдаж байна");
  await expect(row).toHaveAttribute("href", `/admin/bakeries/${slug}`);
  expect(Number(await admin.getByTestId("tab-review").locator("span").textContent())).toBeGreaterThan(0);

  // Search in "all" by part of the name, then narrow by status.
  await admin.getByTestId("tab-all").click();
  const search = admin.getByRole("form", { name: "Хайлт" });
  await search.getByLabel("Нэр эсвэл хаяг").fill(name.split(" ")[1]);
  await search.getByRole("button", { name: "Хайх" }).click();
  await expect(admin.getByTestId("admin-row")).toHaveCount(1);
  await search.getByLabel("Төлөв").selectOption("approved");
  await search.getByRole("button", { name: "Хайх" }).click();
  await expect(admin.getByTestId("empty")).toBeVisible();

  // Once approved it leaves the review queue.
  approveBakery(slug);
  await admin.goto("/admin/bakeries");
  await expect(admin.getByTestId("admin-row").filter({ hasText: name })).toHaveCount(0);

  // Junk query values do not break the page.
  expect((await admin.goto("/admin/bakeries?tab=toString&status=__proto__&page=x"))?.status()).toBe(200);

  await admin.setViewportSize({ width: 375, height: 812 });
  await admin.goto("/admin/bakeries?tab=all");
  expect(await admin.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await adminContext.close();
});

test("the admin's «Самбар» counts what needs attention and leads to each part", async ({ browser }, info) => {
  const client = await newClient(browser);
  const admin = await client.newPage();
  await login(admin, "admin@test.example", "test-only-admin-password");
  await expect(admin).toHaveURL("/admin");
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText("Самбар");
  await expect(admin.getByTestId("open-disputes")).toHaveText(/^\d+$/);
  for (const [name, url] of [
    ["Бэйкериуд", /\/admin\/bakeries$/],
    ["Данс шалгах", /\/admin\/bakeries\?tab=reverify$/],
    ["Санал болгож буй", /\/admin\/featured$/],
  ] as const) {
    await admin.goto("/admin");
    await admin.getByRole("link", { name: new RegExp(`^${name}`) }).last().click(); // the dashboard row, after the side menu
    await expect(admin).toHaveURL(url);
  }
  await admin.setViewportSize({ width: 375, height: 812 });
  await admin.goto("/admin");
  expect(await admin.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await admin.screenshot({ path: info.outputPath("admin-dashboard-phone.png"), fullPage: true });
  await admin.setViewportSize({ width: 1280, height: 860 });
  await admin.screenshot({ path: info.outputPath("admin-dashboard-desk.png") });
  await client.close();
});
