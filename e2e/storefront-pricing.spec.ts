import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { openBakery, registerUser } from "./helpers";

async function submitIn(page: Page, formLabel: string, fields: Record<string, string>, button: string) {
  const form = page.getByRole("form", { name: formLabel });
  for (const [label, value] of Object.entries(fields)) await form.getByLabel(label).fill(value);
  await form.getByRole("button", { name: button }).click();
}

test("an owner builds the custom cake price list", async ({ page }) => {
  await registerUser(page);
  await openBakery(page);
  await page.goto("/dashboard/storefront");
  await page.getByRole("link", { name: "Үнэ тохируулах" }).click();
  await expect(page).toHaveURL("/dashboard/storefront/pricing");

  const sizes = page.getByTestId("size-row");
  await submitIn(page, "Хэмжээ нэмэх", { "Шинэ хэмжээний нэр": "1 кг", "Шинэ хэмжээний хүний тоо": "8", "Шинэ хэмжээний үнэ": "45000" }, "Хэмжээ нэмэх");
  await expect(sizes).toHaveCount(1);
  await submitIn(page, "Хэмжээ нэмэх", { "Шинэ хэмжээний нэр": "2 кг", "Шинэ хэмжээний үнэ": "80000" }, "Хэмжээ нэмэх");
  await expect(sizes).toHaveCount(2);

  // Reorder: 2 кг first.
  await page.getByRole("button", { name: "2 кг дээш" }).click();
  await expect(sizes.first().getByLabel("Хэмжээний нэр")).toHaveValue("2 кг");

  // A fractional price is blocked by the browser (whole-number field), so nothing is added.
  await submitIn(page, "Хэмжээ нэмэх", { "Шинэ хэмжээний нэр": "3 кг", "Шинэ хэмжээний үнэ": "1.5" }, "Хэмжээ нэмэх");
  await expect(sizes).toHaveCount(2);

  // Groups and options.
  await submitIn(page, "Бүлэг нэмэх", { "Шинэ бүлгийн нэр": "Амт" }, "Бүлэг нэмэх");
  await submitIn(page, "Амт-д сонголт нэмэх", { "Шинэ сонголтын нэр": "Шоколад", "Шинэ сонголтын үнэ": "5000" }, "Сонголт нэмэх");
  const decorForm = page.getByRole("form", { name: "Бүлэг нэмэх" });
  await decorForm.getByLabel("Шинэ бүлгийн нэр").fill("Чимэглэл");
  await decorForm.getByLabel("Олон сонголт").check();
  await decorForm.getByRole("button", { name: "Бүлэг нэмэх" }).click();
  await submitIn(page, "Чимэглэл-д сонголт нэмэх", { "Шинэ сонголтын нэр": "Цэцэг", "Шинэ сонголтын үнэ": "15000" }, "Сонголт нэмэх");

  const groups = page.getByTestId("group-card");
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(1).getByLabel("Олон сонголт")).toBeChecked();
  await expect(page.getByTestId("option-row")).toHaveCount(2);

  // Edit an option price, set the lead time, then reload: everything persisted.
  const choc = page.getByRole("form", { name: "Сонголт Шоколад" });
  await choc.getByLabel("Нэмэлт үнэ").fill("6000");
  await choc.getByRole("button", { name: "Хадгалах" }).click();
  await expect(choc.getByTestId("saved")).toBeVisible();
  await submitIn(page, "Захиалгын хугацаа", { "Хамгийн багадаа": "3" }, "Хадгалах");
  await expect(page.getByRole("form", { name: "Захиалгын хугацаа" }).getByTestId("saved")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("form", { name: "Сонголт Шоколад" }).getByLabel("Нэмэлт үнэ")).toHaveValue("6000");
  await expect(page.getByLabel("Хамгийн багадаа")).toHaveValue("3");

  // Deleting a group removes its options.
  await page.getByRole("button", { name: "Чимэглэл бүлэг устгах" }).click();
  await expect(groups).toHaveCount(1);
  await expect(page.getByTestId("option-row")).toHaveCount(1);

  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
