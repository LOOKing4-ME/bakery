import { expect, test } from "./fixtures";
import { openBakery, registerUser } from "./helpers";

test("a тогооч ticks the cake catalog, prices it and opens «Өөрийн торт бүтээх»", async ({ page }) => {
  await registerUser(page);
  await openBakery(page);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Торт, сонголт, үнэ" }).click();
  await expect(page).toHaveURL("/dashboard/storefront/cake");
  await expect(page.getByTestId("cake-missing")).toContainText("Хэлбэр");

  const form = page.getByTestId("cake-kind-form");
  const save = async () => {
    await form.getByRole("button", { name: "Хадгалах" }).click();
    await expect(form.getByRole("status")).toHaveText("Хадгалагдлаа.");
  };
  const tab = async (name: RegExp, kind: string) => {
    await page.getByRole("navigation", { name: "Ангилал" }).getByRole("link", { name }).click();
    await expect(page).toHaveURL(`/dashboard/storefront/cake?kind=${kind}`);
  };

  await form.getByRole("checkbox", { name: "Дугуй", exact: true }).check();
  await save();

  await tab(/^Хэмжээ/, "size");
  await form.getByRole("checkbox", { name: /^1 кг/ }).check();
  await form.getByRole("button", { name: "Хадгалах" }).click();
  await expect(form.getByRole("status")).toContainText("суурь үнэ"); // a ticked size needs a base price
  await form.getByLabel("1 кг: суурь үнэ").fill("45,000");
  await save();

  await tab(/^Давхар/, "tier");
  await form.getByRole("checkbox", { name: "1 давхар", exact: true }).check();
  await save();
  await tab(/^Амт/, "flavor");
  await form.getByRole("button", { name: "Бүгдийг сонгох" }).click();
  await save();
  await tab(/^Өнгө/, "color");
  await form.getByRole("checkbox").first().check();
  await save();

  await page.reload();
  await expect(page.getByTestId("cake-ready")).toBeVisible();
  await tab(/^Хэмжээ/, "size");
  await expect(form.getByLabel("1 кг: суурь үнэ")).toHaveValue("45,000");
});

test("a тогооч who said no to custom cakes can turn them on later", async ({ page }) => {
  await registerUser(page);
  await openBakery(page);
  await page.goto("/dashboard/storefront/cake");
  const toggle = page.getByRole("form", { name: "Захиалгат торт" });
  await toggle.getByRole("button", { name: "Түр зогсоох" }).click();
  await expect(toggle).toContainText("Захиалгат торт хийхгүй");
  await expect(page.getByTestId("cake-missing")).toContainText("түр зогссон");
  await toggle.getByRole("button", { name: "Нээх" }).click();
  await expect(toggle).toContainText("Захиалгат торт хийнэ");
});
