import { expect, newClient, test } from "./fixtures";
import { registerUser } from "./helpers";

const uniqueSuffix = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

test("a customer opens a draft bakery and becomes a baker", async ({ page }, info) => {
  const user = await registerUser(page, { name: "Тогооч Сараа" });

  await page.getByTestId("nav-profile").click();
  await expect(page.getByTestId("profile-name")).toHaveText("Тогооч Сараа");
  await expect(page.getByTestId("profile-phone")).toHaveText(`${user.local.slice(0, 4)} ••••`);
  await page.screenshot({ path: info.outputPath("profile.png") });
  await page.getByRole("link", { name: "Бэйкери нээх" }).click();
  await expect(page).toHaveURL("/dashboard/bakery/new");
  await expect(page.getByLabel("Холбоо барих утас")).toHaveValue(user.e164);

  // The address is suggested from the Cyrillic name until the owner edits it.
  await page.getByLabel("Бэйкерийн нэр").fill("Сайхан Бялуу");
  await expect(page.getByLabel("Дэлгүүрийн хаяг")).toHaveValue("saikhan-byaluu");

  const slug = `saikhan-${uniqueSuffix()}`;
  await page.getByLabel("Дэлгүүрийн хаяг").fill(slug);
  await page.getByRole("radio", { name: /Тийм/ }).check();
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: info.outputPath("open-bakery.png"), fullPage: true });
  await page.getByRole("button", { name: "Бэйкери нээх" }).click();

  await expect(page).toHaveURL("/dashboard");
  await expect(page.getByTestId("bakery-name")).toHaveText("Сайхан Бялуу");
  await expect(page.getByTestId("bakery-status")).toHaveText("Ноорог");
  await expect(page.getByText(`/b/${slug}`)).toBeVisible();

  // A second bakery is not offered.
  await page.goto("/dashboard/bakery/new");
  await expect(page).toHaveURL("/dashboard");
  await page.goto("/profile");
  await expect(page.getByRole("link", { name: "Миний бэйкери" })).toBeVisible();

  // "Delivers" was the answer: the dashboard asks for the fee and districts, and nothing is offered until then.
  await page.goto("/dashboard");
  await page.getByTestId("delivery-reminder").click();
  await expect(page).toHaveURL("/dashboard/storefront/fulfillment");
});

test("taken and reserved addresses are refused with the typed values kept", async ({ page, browser }) => {
  const slug = `taken-${uniqueSuffix()}`;
  await registerUser(page);
  await page.goto("/dashboard/bakery/new");
  await page.getByRole("radio", { name: /Үгүй/ }).check();
  await page.getByLabel("Бэйкерийн нэр").fill("Анхны");
  await page.getByLabel("Дэлгүүрийн хаяг").fill(slug);
  await page.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(page).toHaveURL("/dashboard");

  const other = await newClient(browser);
  const tab = await other.newPage();
  await registerUser(tab);
  await tab.goto("/dashboard");
  await expect(tab).toHaveURL("/dashboard/bakery/new");
  await tab.getByRole("radio", { name: /Тийм/ }).check();
  await tab.getByLabel("Бэйкерийн нэр").fill("Хоёр дахь");
  await tab.getByLabel("Дэлгүүрийн хаяг").fill(slug);
  await tab.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(tab.getByTestId("form-error")).toContainText("өөр бэйкери ашиглаж");
  await expect(tab.getByLabel("Бэйкерийн нэр")).toHaveValue("Хоёр дахь");
  await expect(tab.getByRole("radio", { name: /Тийм/ })).toBeChecked();

  await tab.getByLabel("Дэлгүүрийн хаяг").fill("admin");
  await tab.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(tab.getByTestId("form-error")).toContainText("ашиглах боломжгүй");
  await other.close();
});
