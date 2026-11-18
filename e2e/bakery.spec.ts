import { expect, newClient, test } from "./fixtures";
import { registerUser } from "./helpers";

const uniqueSuffix = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

test("a customer opens a draft bakery and becomes a baker", async ({ page }) => {
  const user = await registerUser(page, { name: "Тогооч Сараа" });

  await page.getByRole("link", { name: "Бэйкери нээх" }).click();
  await expect(page).toHaveURL("/dashboard/bakery/new");
  await expect(page.getByLabel("Холбоо барих утас")).toHaveValue(user.e164);

  // The address is suggested from the Cyrillic name until the owner edits it.
  await page.getByLabel("Бэйкерийн нэр").fill("Сайхан Бялуу");
  await expect(page.getByLabel("Дэлгүүрийн хаяг")).toHaveValue("saikhan-byaluu");

  const slug = `saikhan-${uniqueSuffix()}`;
  await page.getByLabel("Дэлгүүрийн хаяг").fill(slug);
  await page.getByRole("button", { name: "Бэйкери нээх" }).click();

  await expect(page).toHaveURL("/dashboard");
  await expect(page.getByTestId("bakery-name")).toHaveText("Сайхан Бялуу");
  await expect(page.getByTestId("bakery-status")).toHaveText("Ноорог");
  await expect(page.getByText(`/b/${slug}`)).toBeVisible();

  // A second bakery is not offered.
  await page.goto("/dashboard/bakery/new");
  await expect(page).toHaveURL("/dashboard");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Миний бэйкери" })).toBeVisible();
});

test("taken and reserved addresses are refused with the typed values kept", async ({ page, browser }) => {
  const slug = `taken-${uniqueSuffix()}`;
  await registerUser(page);
  await page.goto("/dashboard/bakery/new");
  await page.getByLabel("Бэйкерийн нэр").fill("Анхны");
  await page.getByLabel("Дэлгүүрийн хаяг").fill(slug);
  await page.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(page).toHaveURL("/dashboard");

  const other = await newClient(browser);
  const tab = await other.newPage();
  await registerUser(tab);
  await tab.goto("/dashboard");
  await expect(tab).toHaveURL("/dashboard/bakery/new");
  await tab.getByLabel("Бэйкерийн нэр").fill("Хоёр дахь");
  await tab.getByLabel("Дэлгүүрийн хаяг").fill(slug);
  await tab.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(tab.getByTestId("form-error")).toContainText("өөр бэйкери ашиглаж");
  await expect(tab.getByLabel("Бэйкерийн нэр")).toHaveValue("Хоёр дахь");

  await tab.getByLabel("Дэлгүүрийн хаяг").fill("admin");
  await tab.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(tab.getByTestId("form-error")).toContainText("ашиглах боломжгүй");
  await other.close();
});
