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
  await expect(page.getByLabel("Утас", { exact: true })).toHaveValue(user.e164);

  // The address is suggested from the Cyrillic name until the owner edits it.
  await page.getByLabel("Нэр", { exact: true }).fill("Сайхан Бялуу");
  await expect(page.getByLabel("Хаяг", { exact: true })).toHaveValue("saikhan-byaluu");

  const slug = `saikhan-${uniqueSuffix()}`;
  await page.getByLabel("Хаяг", { exact: true }).fill(slug);
  // Two steps (canvas "13 · Бэйкери нээх"): first name, address and phone, then what it does.
  await page.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await page.getByRole("radio", { name: /Тийм/ }).check();
  await page.getByRole("radio", { name: /^Хийнэ/ }).check();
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
  await page.getByLabel("Нэр", { exact: true }).fill("Анхны");
  await page.getByLabel("Хаяг", { exact: true }).fill(slug);
  await page.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await page.getByRole("radio", { name: /Үгүй/ }).check();
  await page.getByRole("radio", { name: /^Хийхгүй/ }).check();
  await page.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(page).toHaveURL("/dashboard");

  const other = await newClient(browser);
  const tab = await other.newPage();
  await registerUser(tab);
  await tab.goto("/dashboard");
  await expect(tab).toHaveURL("/dashboard/bakery/new");
  await tab.getByLabel("Нэр", { exact: true }).fill("Хоёр дахь");
  await tab.getByLabel("Хаяг", { exact: true }).fill(slug);
  await tab.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await tab.getByRole("radio", { name: /Тийм/ }).check();
  await tab.getByRole("radio", { name: /^Хийнэ/ }).check();
  await tab.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(tab.getByTestId("form-error")).toContainText("өөр бэйкери ашиглаж");
  await expect(tab.getByLabel("Нэр", { exact: true })).toHaveValue("Хоёр дахь");
  // Back on the first step; the answer on the second is kept too.
  await tab.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await expect(tab.getByRole("radio", { name: /Тийм/ })).toBeChecked();
  await tab.getByRole("button", { name: "Өмнөх алхам" }).click();

  // The refusal takes the owner back to the first step, where the address is.
  await tab.getByLabel("Хаяг", { exact: true }).fill("admin");
  await tab.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await tab.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(tab.getByTestId("form-error")).toContainText("ашиглах боломжгүй");
  await other.close();
});
