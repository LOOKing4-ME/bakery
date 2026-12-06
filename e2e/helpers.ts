import { execSync } from "node:child_process";
import { type Page, expect } from "@playwright/test";
import { lastMessageTo } from "./outbox";

/** A fresh Mongolian mobile number: 9 + 7 random digits. */
export function freshPhone() {
  const local = `9${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  return { local, e164: `+976${local}` };
}

export const codeFrom = (text: string) => text.match(/\b(\d{6})\b/)![1];
export const wrongCode = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

export async function smsCode(e164: string) {
  return codeFrom((await lastMessageTo("sms", e164)).text);
}

/** Registers through the UI (details → SMS code) and ends signed in on the home page. */
export async function registerUser(page: Page, opts: { name?: string; email?: string; password?: string } = {}) {
  const phone = freshPhone();
  const name = opts.name ?? "Тест Хэрэглэгч";
  const password = opts.password ?? "password123";

  await page.goto("/register");
  await page.getByLabel("Нэр").fill(name);
  await page.getByLabel("Утасны дугаар").fill(phone.local);
  await page.getByLabel("Нууц үг").fill(password);
  if (opts.email) await page.getByLabel("Имэйл (заавал биш)").fill(opts.email);
  await page.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await expect(page.getByTestId("otp-phone")).toHaveText(phone.e164);

  await page.getByLabel("Код").fill(await smsCode(phone.e164));
  await page.getByRole("button", { name: "Баталгаажуулах" }).click();
  await expect(page.getByTestId("current-user")).toHaveText(name);
  return { ...phone, name, password };
}

/** Signs out from the profile (asked to confirm) and ends on the home page. */
export async function logout(page: Page) {
  await page.goto("/profile");
  await page.getByTestId("logout-start").click();
  await page.getByRole("button", { name: "Тийм, гарах" }).click();
  await expect(page.getByRole("link", { name: "Нэвтрэх" })).toBeVisible();
}

export async function login(page: Page, identifier: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Утас эсвэл имэйл").fill(identifier);
  await page.getByLabel("Нууц үг").fill(password);
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
}

/** Opens a draft bakery for the signed-in user; returns its slug. */
export async function openBakery(page: Page, name = "Сайхан Бялуу") {
  const slug = `shop-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  await page.goto("/dashboard/bakery/new");
  await page.getByLabel("Нэр", { exact: true }).fill(name);
  await page.getByLabel("Хаяг", { exact: true }).fill(slug);
  await page.getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await page.getByRole("radio", { name: /Үгүй/ }).check();
  await page.getByRole("radio", { name: /^Хийнэ/ }).check();
  await page.getByRole("button", { name: "Бэйкери нээх" }).click();
  await expect(page.getByTestId("bakery-status")).toHaveText("Ноорог");
  return slug;
}

/** Fills the bakery profile so it moves to pending review. */
export async function completeProfile(page: Page, holder = "Номин Бат") {
  await page.goto("/dashboard/bakery/profile");
  await page.getByLabel("Хаяг").fill("ХУД, 3-р хороо, 12-р байр");
  await page.getByLabel("Хэлбэр").selectOption("individual");
  await page.getByLabel("Регистрийн дугаар").fill("УБ12345678");
  await page.getByLabel("Банк").selectOption("khan");
  await page.getByLabel("Дансны дугаар").fill("5012345678");
  await page.getByLabel("Данс эзэмшигчийн нэр").fill(holder);
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByTestId("bakery-status")).toHaveText("Шалгагдаж байна");
}

/** Approves a bakery through the admin CLI against the test database. */
export function approveBakery(slug: string): string {
  return execSync(`pnpm -s dotenv run -q -f .env.test --override -- tsx scripts/cli.ts bakery:approve ${slug} --yes`, {
    encoding: "utf8",
  });
}

/**
 * Builds a cake on /b/<slug>/cake (seedExamplePricing's choices: 2 кг, optionally Цэцэг and a photo) and sends it from
 * the first day and window. The tab must be signed in. Returns the order code.
 */
export async function sendCake(tab: Page, slug: string, opts: { flower?: boolean; photo?: Buffer; note?: string } = {}) {
  await tab.goto(`/b/${slug}/cake`);
  await tab.getByRole("radio", { name: /2 кг/ }).check();
  const heading = tab.getByRole("heading", { level: 1 });
  while ((await heading.textContent()) !== "Хэзээ, хаанаас авах вэ?") {
    const title = await heading.textContent();
    if (opts.flower && title === "Чимэглэлээ сонго") await tab.getByRole("checkbox", { name: /Цэцэг/ }).check();
    if (opts.photo && title === "Жишээ зураг нэмэх") {
      await tab.locator("input[type=file]").setInputFiles({ name: "idea.jpg", mimeType: "image/jpeg", buffer: opts.photo });
      await expect(tab.getByRole("img", { name: "Жишээ зураг 1" })).toBeVisible();
    }
    await tab.getByRole("button", { name: /^Дараах:/ }).click();
    await expect(heading).not.toHaveText(title!);
  }
  if (opts.note) await tab.getByLabel("Тогоочид хэлэх зүйл").fill(opts.note);
  await tab.getByRole("button", { name: "Хүсэлт илгээх" }).click();
  await expect(tab).toHaveURL(/\/orders\/[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  return tab.url().split("/").at(-1)!;
}
