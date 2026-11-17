import { execSync } from "node:child_process";
import { expect, newClient, test } from "./fixtures";
import { openBakery, registerUser } from "./helpers";

const approve = (slug: string) =>
  execSync(`pnpm -s dotenv run -q -f .env.test --override -- tsx scripts/cli.ts bakery:approve ${slug} --yes`, {
    encoding: "utf8",
  });

test("a bakery page is a preview for its owner, 404 for others, and public once approved", async ({ page, browser }) => {
  const owner = await registerUser(page, { name: "Номин" });
  const slug = await openBakery(page, "Номины Бялуу");

  await page.goto("/dashboard/bakery/profile");
  await page.getByLabel("Хаяг").fill("ХУД, 3-р хороо, 12-р байр");
  await page.getByLabel("Хэлбэр").selectOption("individual");
  await page.getByLabel("Регистрийн дугаар").fill("УБ12345678");
  await page.getByLabel("Банк").selectOption("khan");
  await page.getByLabel("Дансны дугаар").fill("5012345678");
  await page.getByLabel("Данс эзэмшигчийн нэр").fill("Номин Бат");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("bakery-status")).toHaveText("Шалгагдаж байна");

  await page.goto("/dashboard/storefront");
  await page.getByLabel("Бидний тухай").fill("Хуримын торт хийдэг.");
  await page.getByLabel("Дүүрэг").selectOption("khan_uul");
  await page.getByLabel("Хурим").check();
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("intro-saved")).toBeVisible();

  // Owner preview.
  await page.getByRole("link", { name: "Хуудсаа харах →" }).click();
  await expect(page).toHaveURL(`/b/${slug}`);
  await expect(page.getByTestId("preview-banner")).toBeVisible();
  await expect(page.getByTestId("bakery-title")).toHaveText("Номины Бялуу");

  // Anyone else: 404.
  const visitor = await newClient(browser);
  const tab = await visitor.newPage();
  expect((await tab.goto(`/b/${slug}`))?.status()).toBe(404);
  await expect(tab.getByRole("heading", { name: "Хуудас олдсонгүй" })).toBeVisible();

  // Approved: public, no preview banner, nothing private in the HTML.
  approve(slug);
  const res = await tab.goto(`/b/${slug}`);
  expect(res?.status()).toBe(200);
  await expect(tab.getByTestId("preview-banner")).toHaveCount(0);
  await expect(tab.getByTestId("bakery-about")).toHaveText("Хуримын торт хийдэг.");
  await expect(tab.getByText("Хан-Уул")).toBeVisible();
  await expect(tab.getByText("Хурим", { exact: true })).toBeVisible();
  await expect(tab.getByText("ХУД, 3-р хороо, 12-р байр")).toBeVisible();

  const html = await res!.text();
  for (const secret of ["УБ12345678", "5012345678", "•••• 5678", "Номин Бат"]) expect(html).not.toContain(secret);
  // The account phone is only on the page because the owner kept it as the contact number.
  expect(await tab.getByTestId("bakery-phone").textContent()).toBe(`${owner.local.slice(0, 4)} ${owner.local.slice(4)}`);

  await tab.setViewportSize({ width: 375, height: 812 });
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await visitor.close();
});

test("unknown bakery addresses are 404", async ({ page }) => {
  expect((await page.goto("/b/no-such-bakery"))?.status()).toBe(404);
});
