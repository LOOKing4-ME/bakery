import { seedExamplePricing } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";

test("visitors find an approved bakery by district and event (spec: Хан-Уул + Хурим)", async ({ page, browser }) => {
  const name = `Олдох Бялуу ${Date.now().toString(36)}`;
  await registerUser(page);
  const slug = await openBakery(page, name);
  await completeProfile(page);

  await page.goto("/dashboard/storefront");
  await page.getByLabel("Дүүрэг").selectOption("khan_uul");
  await page.getByLabel("Хурим").check();
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("intro-saved")).toBeVisible();
  seedExamplePricing(slug);

  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  const card = tab.getByTestId("bakery-card").filter({ hasText: name });

  // Not listed before approval.
  await tab.goto("/?district=khan_uul&event=wedding");
  await expect(card).toHaveCount(0);

  approveBakery(slug);

  // Filter through the form.
  await tab.goto("/");
  const filters = tab.getByRole("form", { name: "Шүүлтүүр" });
  await filters.getByLabel("Дүүрэг").selectOption("khan_uul");
  await filters.getByLabel("Арга хэмжээ").selectOption("wedding");
  await filters.getByRole("button", { name: "Шүүх" }).click();
  await expect(tab).toHaveURL(/district=khan_uul/);
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Хан-Уул");
  await expect(card).toContainText("Суурь үнэ 45,000₮-өөс");

  // Not in other combinations.
  await tab.goto("/?district=nalaikh&event=wedding");
  await expect(card).toHaveCount(0);
  await tab.goto("/?district=khan_uul&event=corporate");
  await expect(card).toHaveCount(0);

  // Junk filters are ignored rather than failing.
  const junk = await tab.goto("/?district=toString&event=__proto__&page=abc");
  expect(junk?.status()).toBe(200);

  // The card opens the bakery page.
  await tab.goto("/?district=khan_uul&event=wedding");
  await card.click();
  await expect(tab).toHaveURL(`/b/${slug}`);

  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto("/");
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await visitor.close();
});
