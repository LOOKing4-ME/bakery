import { seedOpenBakery, sql } from "./db";
import { expect, test } from "./fixtures";

// The picks are one shared table: never leave them for the next test, even when this one fails.
test.afterEach(() => sql(`DELETE FROM "FeaturedBakery";`));

// SPEC-design-v2.md: the home page's "Санал болгож буй" shows the admin's picks in their order, as a turning carousel;
// gone when nothing is picked, while searching or filtering, and flat with less motion.
test("the home carousel shows the admin's picks in order and turns by dot, key and finger", async ({ page }, info) => {
  sql(`DELETE FROM "FeaturedBakery";`); // shared table: start empty
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.getByTestId("featured")).toHaveCount(0);

  const tag = Date.now().toString(36);
  const names = ["Нэг", "Хоёр", "Гурав"].map((n) => `${n} ${tag}`);
  const slugs = names.map((n) => seedOpenBakery(n));
  // Picked in reverse order: the carousel follows the admin's order, not the age of the bakeries.
  sql(
    [...slugs]
      .reverse()
      .map(
        (slug, i) => `INSERT INTO "FeaturedBakery" ("bakeryId","position","addedById")
          SELECT b."id", ${i}, u."id" FROM "Bakery" b, "User" u WHERE b."slug" = '${slug}' AND u."email" = 'admin@test.example';`,
      )
      .join("\n"),
  );

  await page.goto("/");
  const carousel = page.getByTestId("featured-carousel");
  await expect(carousel).toHaveAttribute("data-current", "0");
  const middle = () => carousel.getByRole("link");
  await expect(middle()).toHaveAccessibleName(`${names[2]} нээх`);
  await page.screenshot({ path: info.outputPath("home-carousel.png") });
  // The side cards reach past the edges without making the page scroll sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // Dots.
  await page.getByRole("button", { name: `2-р санал: ${names[1]}` }).click();
  await expect(carousel).toHaveAttribute("data-current", "1");
  await expect(middle()).toHaveAccessibleName(`${names[1]} нээх`);

  // Keys, wrapping round.
  await page.getByRole("button", { name: `2-р санал: ${names[1]}` }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(carousel).toHaveAttribute("data-current", "0");

  // A drag to the left brings the next card; it does not open anything. From the top of the page, so the fixed
  // header is not over the carousel.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByTestId("home-header")).toHaveAttribute("data-hidden", "false");
  const box = (await carousel.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2 + 60, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 120, y, { steps: 6 });
  await page.mouse.up();
  await expect(carousel).toHaveAttribute("data-current", "1");
  await expect(page).toHaveURL(/\/$/);

  // The middle card opens its bakery.
  await middle().click();
  await expect(page).toHaveURL(`/b/${slugs[1]}`);

  // Not while searching or filtering.
  await page.goto("/?delivery=1");
  await expect(page.getByTestId("featured")).toHaveCount(0);

  // Less motion: the same carousel, but the cards change places at once instead of gliding.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(carousel).toHaveAttribute("data-current", "0");
  await page.getByRole("button", { name: `2-р санал: ${names[1]}` }).click();
  await expect(carousel).toHaveAttribute("data-current", "1");
  expect(await carousel.locator("[style*=translateX]").first().evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
