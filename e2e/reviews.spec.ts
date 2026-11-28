import { seedCustomOrder, sql } from "./db";
import { expect, newClient, test } from "./fixtures";
import { approveBakery, completeProfile, login, openBakery, registerUser } from "./helpers";
import { lastNotification } from "./notices";

// SPEC-reviews.md: the customer of a handed-over order rates it and may edit the rating any time; the тогооч sees it.
test("the customer rates a handed-over order; the тогооч, the public page and an admin see it", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const baker = await registerUser(page);
  const slug = await openBakery(page, "Үнэлгээ Бялуу");
  await completeProfile(page);
  approveBakery(slug);
  const client = await newClient(browser);
  const tab = await client.newPage();
  const customer = await registerUser(tab, { name: "Сараа Батболд" });
  const code = seedCustomOrder(slug, customer.e164, "RVWE-2345");
  sql(`UPDATE "Order" SET "status" = 'handed_over', "handedOverAt" = now(), "closedAt" = now() WHERE "code" = '${code}'`);

  await tab.setViewportSize({ width: 375, height: 812 });
  await tab.goto(`/orders/${code}`);
  const form = tab.getByTestId("review-form");
  await expect(form).toContainText("олон нийтэд харагдана");
  await form.getByLabel("4 од").check({ force: true });
  await form.getByLabel(/Сэтгэгдэл/).fill("Амттай, цагтаа хүргэсэн");
  await form.getByRole("button", { name: "Үнэлгээ илгээх" }).click();
  const mine = tab.getByTestId("my-review");
  await expect(mine).toContainText("Амттай, цагтаа хүргэсэн");
  await expect(mine.getByLabel("4 од")).toBeVisible();
  expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await mine.screenshot({ path: info.outputPath("my-review.png") });
  expect((await lastNotification(baker.e164)).text).toBe(`${code} захиалгад 4 одтой үнэлгээ ирлээ.`);

  await mine.getByTestId("edit-review").click();
  await tab.getByTestId("review-form").getByLabel("5 од").check({ force: true });
  await tab.getByTestId("review-form").getByRole("button", { name: "Хадгалах" }).click();
  await expect(tab.getByTestId("my-review").getByLabel("5 од")).toBeVisible();

  await page.goto("/dashboard");
  await page.getByTestId("reviews-link").click();
  await expect(page.getByTestId("rating-summary")).toContainText("5.0 · 1 үнэлгээ");
  const review = page.getByTestId("review");
  await expect(review).toContainText("Амттай, цагтаа хүргэсэн");
  await expect(review).toContainText("Сараа Б.");
  await expect(review).toContainText("Засварласан");
  await expect(review).toContainText(code);

  // R3: the public page — average and count; a tap opens the reviews; nothing private; works without signing in.
  const visitor = await newClient(browser);
  const pub = await visitor.newPage();
  await pub.setViewportSize({ width: 375, height: 812 });
  await pub.goto(`/b/${slug}`);
  const rating = pub.getByTestId("rating");
  await expect(rating.getByTestId("rating-average")).toHaveText("5.0");
  await expect(rating).toContainText("1 үнэлгээ");
  await expect(pub.getByTestId("public-review")).toBeHidden();
  await rating.locator("summary").click();
  await expect(pub.getByTestId("public-review")).toContainText("Амттай, цагтаа хүргэсэн");
  await expect(pub.getByTestId("public-review")).toContainText("Сараа Б.");
  const html = await pub.content();
  expect(html).not.toContain("Батболд");
  expect(html).not.toContain(code);
  expect(await pub.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await rating.screenshot({ path: info.outputPath("public-rating.png") });

  // An admin hides it: gone from the public page, marked for the customer.
  const adminContext = await newClient(browser);
  const admin = await adminContext.newPage();
  await login(admin, "admin@test.example", "test-only-admin-password");
  await expect(admin).toHaveURL(/\/admin$/); // admins land on their dashboard
  await admin.goto(`/admin/bakeries/${slug}`);
  await admin.getByTestId("admin-review").getByTestId("review-toggle").click();
  await expect(admin.getByTestId("admin-review")).toContainText("нуусан");
  await adminContext.close();
  await pub.reload();
  await expect(pub.getByTestId("rating")).toHaveCount(0);
  await tab.reload();
  await expect(tab.getByTestId("my-review")).toContainText("Админ нуусан");
  await visitor.close();
  await client.close();
});
