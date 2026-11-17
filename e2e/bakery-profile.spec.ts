import { expect, test } from "./fixtures";
import { openBakery, registerUser } from "./helpers";

test("an owner completes the profile; the bakery waits for review with a masked account", async ({ page }) => {
  await registerUser(page);
  await openBakery(page);
  await page.getByRole("link", { name: "Бөглөх" }).click();
  await expect(page).toHaveURL("/dashboard/bakery/profile");

  await page.getByLabel("Хаяг").fill("БЗД, 26-р хороо, 15-р байр");
  await page.getByLabel("Хэлбэр").selectOption("individual");
  await page.getByLabel("Регистрийн дугаар").fill("1234567"); // a company number for a person
  await page.getByLabel("Банк").selectOption("khan");
  await page.getByLabel("Дансны дугаар").fill("5012 3456 78");
  await page.getByLabel("Данс эзэмшигчийн нэр").fill("Бат Болд");
  await page.getByRole("button", { name: "Хадгалах" }).click();

  await expect(page.getByTestId("form-error")).toContainText("Регистрийн дугаар буруу");
  await expect(page.getByLabel("Хаяг")).toHaveValue("БЗД, 26-р хороо, 15-р байр");
  await expect(page.getByLabel("Банк")).toHaveValue("khan");

  await page.getByLabel("Регистрийн дугаар").fill("уб12345678");
  await page.getByLabel("Дансны дугаар").fill("5012 3456 78");
  await page.getByRole("button", { name: "Хадгалах" }).click();

  await expect(page).toHaveURL("/dashboard?saved=1");
  await expect(page.getByTestId("profile-saved")).toBeVisible();
  await expect(page.getByTestId("bakery-status")).toHaveText("Шалгагдаж байна");
  await expect(page.getByTestId("bank-account")).toHaveText("Хаан банк •••• 5678");
  await expect(page.getByTestId("bank-verified")).toHaveText("Админ шалгаагүй");
  await expect(page.locator("body")).not.toContainText("5012345678");

  // Editing later: the stored account is masked and may be left empty.
  await page.getByRole("link", { name: "Засах" }).click();
  await expect(page.getByLabel("Регистрийн дугаар")).toHaveValue("УБ12345678");
  await expect(page.getByLabel("Дансны дугаар")).toHaveValue("");
  await expect(page.getByLabel("Дансны дугаар")).toHaveAttribute("placeholder", "•••• 5678");
  await page.getByLabel("Хаяг").fill("ХУД, 3-р хороо");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("bank-account")).toHaveText("Хаан банк •••• 5678");
});

test("only bakery owners can open the profile page", async ({ page }) => {
  await registerUser(page);
  const res = await page.goto("/dashboard/bakery/profile");
  expect(res?.status()).toBe(403);
});
