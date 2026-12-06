import sharp from "sharp";
import { seedExamplePricing } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";
/** Goes through the builder as the bakery's owner and presses send. */
async function sendCakeExpectingError(page: import("@playwright/test").Page, slug: string) {
  await page.goto(`/b/${slug}/cake`);
  const heading = page.getByRole("heading", { level: 1 });
  while ((await heading.textContent()) !== "Хэзээ, хаанаас авах вэ?") {
    const title = await heading.textContent();
    await page.getByRole("button", { name: /^Дараах:/ }).click();
    await expect(heading).not.toHaveText(title!);
  }
  await page.getByRole("button", { name: "Хүсэлт илгээх" }).click();
}

const photo = () => sharp({ create: { width: 300, height: 300, channels: 3, background: "#f4a261" } }).jpeg().toBuffer();

// SPEC-custom-order.md, O3, now through «Өөрийн торт бүтээх»: build → sign in at the photo step → the draft is still
// there → request with a photo → the тогооч is told.
test("a customer sends a custom-cake request from the cake builder", async ({ page, browser }, info) => {
  // A long journey (three users, two pages each); on the shared dev server it can pass a minute.
  test.setTimeout(120_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Захиалгын Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  seedExamplePricing(slug);

  const client = await newClient(browser);
  const tab = await client.newPage();
  await tab.goto(`/b/${slug}/cake`);
  await tab.getByRole("radio", { name: /2 кг/ }).check();
  for (const next of ["Давхар", "Амт"]) await tab.getByRole("button", { name: `Дараах: ${next}` }).click();
  await tab.getByRole("radio", { name: /Шоколад/ }).check();
  await tab.getByRole("button", { name: "Дараах: Чимэглэл" }).click();
  await tab.getByRole("checkbox", { name: /Цэцэг/ }).check();
  await expect(tab.getByTestId("cake-price")).toHaveText("100,000₮");
  await tab.getByRole("button", { name: "Дараах: Тайлбар" }).click();
  await tab.getByRole("button", { name: "Дараах: Зураг" }).click();

  // Anonymous: sign in from the photo step; ?next= brings them back to it, and the tab kept the cake.
  await tab.getByRole("link", { name: "Нэвтрэх" }).click();
  await expect(tab).toHaveURL(/\/login\?next=/, { timeout: 30_000 });
  const back = decodeURIComponent(new URL(tab.url()).searchParams.get("next")!);
  expect(back).toBe(`/b/${slug}/cake?step=6`);
  await registerUser(tab, { name: "Сараа" });
  await tab.goto(back);
  await expect(tab.getByRole("heading", { level: 1 })).toHaveText("Жишээ зураг нэмэх");
  await expect(tab.getByTestId("cake-price")).toHaveText("100,000₮");
  await tab.locator("input[type=file]").setInputFiles({ name: "ref.jpg", mimeType: "image/jpeg", buffer: await photo() });
  await tab.getByRole("button", { name: "Дараах: Огноо, хүргэлт" }).click();
  await tab.getByLabel("Тогоочид хэлэх зүйл").fill("Ягаан өнгөтэй, «Төрсөн өдрийн мэнд Номин» гэж бичнэ.");
  await tab.getByRole("button", { name: "Хүсэлт илгээх" }).click();

  await expect(tab).toHaveURL(/\/orders\/[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  const code = tab.url().split("/").at(-1)!;
  // The text approved for C6: «өөрийн торт», the day and the window (12–14 is picked first).
  expect((await lastNotification(baker.e164)).text).toMatch(
    new RegExp(`^Шинэ захиалгын хүсэлт ${code}: өөрийн торт, \\d{4}-\\d{2}-\\d{2} 12–14\\. Самбар → Захиалга хэсгээс үнийн санал илгээнэ үү\\.$`),
  );

  // O4: the order page shows what was sent, with the private photo, and the list links to it.
  const detail = tab.getByTestId("order-detail");
  await expect(detail.getByTestId("order-code")).toHaveText(code);
  await expect(detail.getByTestId("order-status")).toHaveText("Үнийн санал хүлээж байна");
  await expect(detail.getByTestId("estimate")).toContainText("100,000₮");
  await expect(detail.getByTestId("order-history")).toContainText("Хүсэлт илгээсэн");
  const img = detail.getByTestId("reference-images").getByRole("img");
  await expect(img).toHaveJSProperty("complete", true);
  expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  const photoUrl = (await img.getAttribute("src"))!;
  const own = await tab.request.get(photoUrl);
  expect(own.status()).toBe(200);
  expect(own.headers()["cache-control"]).toBe("private, no-store");
  expect((await tab.request.get(photoUrl.replace("/orders/media/", "/media/"))).status()).toBe(404);

  await tab.goto("/");
  await tab.getByTestId("nav-orders").click();
  await expect(tab.getByTestId("order-row")).toHaveCount(1);
  await tab.getByTestId("order-row").click();
  await expect(tab).toHaveURL(new RegExp(`/orders/${code}$`));

  // Someone else — another customer, or the тогооч on the customer page — gets a plain 404.
  const other = await newClient(browser);
  const otherTab = await other.newPage();
  await registerUser(otherTab, { name: "Танихгүй" });
  expect((await otherTab.goto(`/orders/${code}`))!.status()).toBe(404);
  expect((await otherTab.request.get(photoUrl)).status()).toBe(404);
  await other.close();
  expect((await page.goto(`/orders/${code}`))!.status()).toBe(404);

  // Phone width: no sideways scrolling on the form or the order page.
  await tab.setViewportSize({ width: 375, height: 812 });
  for (const url of [back, `/orders/${code}`]) {
    await tab.goto(url);
    await expect(tab.locator("main")).toBeVisible();
    expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    if (url === back) await tab.screenshot({ path: info.outputPath("builder-photos.png"), fullPage: true });
  }
  await client.close();
});

test("a тогооч cannot order from their own bakery", async ({ page }) => {
  await registerUser(page);
  const slug = await openBakery(page);
  await completeProfile(page);
  approveBakery(slug);
  seedExamplePricing(slug);
  await sendCakeExpectingError(page, slug);
  await expect(page.getByTestId("form-error")).toHaveText("Өөрийн бэйкериэс захиалах боломжгүй.");
});
