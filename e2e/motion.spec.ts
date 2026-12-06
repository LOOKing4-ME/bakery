import { seedExamplePricing } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser, login } from "./helpers";

// Site design: pages move, but never get in the way. (How it looks is for people; this is that it works.)
test("page transitions keep navigation working, also when interrupted and with less motion", async ({ page, browser }) => {
  await registerUser(page);
  const slug = await openBakery(page, "Хөдөлгөөн Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedExamplePricing(slug);

  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  const errors: string[] = [];
  tab.on("pageerror", (e) => errors.push(e.message));
  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto("/");
  expect(await tab.evaluate(() => typeof document.startViewTransition)).toBe("function");
  const root = tab.locator("html");
  // Remember every kind of movement that was asked for.
  await tab.evaluate(() => {
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
    new MutationObserver(() => document.documentElement.dataset.nav && seen.push(document.documentElement.dataset.nav)).observe(document.documentElement, { attributeFilter: ["data-nav"] });
  });

  await tab.getByTestId("bakery-card").filter({ hasText: "Хөдөлгөөн Бялуу" }).click();
  await expect(tab.getByTestId("bakery-title")).toHaveText("Хөдөлгөөн Бялуу");
  await tab.getByRole("link", { name: "Нүүр хуудас руу буцах" }).click();
  await expect(tab.getByTestId("result-count")).toBeVisible();
  await tab.getByTestId("nav-orders").click();
  await expect(tab).toHaveURL(/\/login\?next=/);
  await expect(root).not.toHaveAttribute("data-nav"); // the last one ended and cleaned up
  expect(await tab.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(expect.arrayContaining(["card", "back", "tab"]));

  // A second tap before the first movement ends goes where the second one says.
  await tab.goto("/");
  await tab.getByTestId("bakery-card").filter({ hasText: "Хөдөлгөөн Бялуу" }).click({ noWaitAfter: true });
  await tab.getByTestId("nav-home").click({ noWaitAfter: true });
  await expect(tab).toHaveURL(/\/$/);
  // The home page has no visible sign-in link now (SPEC-design-v2.md); a guest's Профайл leads there.
  await tab.getByTestId("nav-profile").click();
  await expect(tab).toHaveURL(/\/login/);
  await tab.goBack();
  await expect(tab.getByTestId("result-count")).toBeVisible();

  await tab.emulateMedia({ reducedMotion: "reduce" });
  await tab.getByTestId("bakery-card").filter({ hasText: "Хөдөлгөөн Бялуу" }).click();
  await expect(tab.getByTestId("bakery-title")).toBeVisible();
  expect(errors).toEqual([]);
  await visitor.close();
});

test("a sheet closes when its handle is pulled down, and stays when pulled a little", async ({ page }) => {
  // The home page has no sheet any more (SPEC-design-v2.md); the admin's "add a bakery" sheet is the same component.
  await login(page, "admin@test.example", "test-only-admin-password");
  await expect(page).toHaveURL(/\/admin$/); // admins land on their dashboard
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/admin/featured");
  await page.getByRole("button", { name: /Бэйкери нэмэх|Дүүрсэн/ }).click();
  const sheet = page.getByRole("dialog", { name: "Бэйкери нэмэх" });
  await expect(sheet).toBeVisible();
  const pull = async (by: number) => {
    const handle = sheet.getByTestId("sheet-handle"); // the logout sheets are on the page too, closed
    // Settled, so the handle is where the mouse will be.
    await expect.poll(async () => (await sheet.evaluate((el) => getComputedStyle(el).transform))).toBe("none");
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + by, { steps: 5 });
    await page.mouse.move(box.x + 200, box.y + box.height / 2 + by);
    await page.mouse.up();
  };
  await pull(40);
  await expect(sheet).toBeVisible();
  await pull(200);
  await expect(sheet).toBeHidden();
});
