import { execSync } from "node:child_process";
import { expect, test } from "./fixtures";
import { openBakery, registerUser } from "./helpers";

/** SPEC-identity success criteria end to end: verified sign-up → bakery → profile → admin approval. */
test("a new user opens a bakery that an admin approves", async ({ page }) => {
  await registerUser(page, { name: "Боовчин Номин" });
  const slug = await openBakery(page, "Номины Бялуу");

  await page.getByRole("link", { name: "Бөглөх" }).click();
  await page.getByLabel("Хаяг").fill("СБД, 1-р хороо, 5-р байр");
  await page.getByLabel("Хэлбэр").selectOption("llc");
  await page.getByLabel("Регистрийн дугаар").fill("7654321");
  await page.getByLabel("Банк").selectOption("golomt");
  await page.getByLabel("Дансны дугаар").fill("MN21 0005 0050 5123 4567");
  await page.getByLabel("Данс эзэмшигчийн нэр").fill("Номин Бялуу ХХК");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("bakery-status")).toHaveText("Шалгагдаж байна");

  // Admin approves from the CLI against the same test database.
  const out = execSync(`pnpm -s dotenv run -q -f .env.test --override -- tsx scripts/cli.ts bakery:approve ${slug} --yes`, {
    encoding: "utf8",
  });
  expect(out).toContain("Номин Бялуу ХХК");
  expect(out).toContain("•••• 4567");
  expect(out).not.toContain("005051234567");
  expect(out).toContain("Батлагдлаа");

  await page.reload();
  await expect(page.getByTestId("bakery-status")).toHaveText("Нээлттэй");
  await expect(page.getByTestId("bank-verified")).toHaveText("Баталгаажсан");

  // Changing the account keeps the shop open but needs the admin again.
  await page.getByRole("link", { name: "Засах" }).click();
  await page.getByLabel("Дансны дугаар").fill("1234 5678 90");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("bakery-status")).toHaveText("Нээлттэй");
  await expect(page.getByTestId("bank-verified")).toHaveText("Админ шалгаагүй");
  await expect(page.getByTestId("bank-account")).toHaveText("Голомт банк •••• 7890");
});
