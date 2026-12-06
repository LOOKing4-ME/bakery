import { expect, test } from "./fixtures";
import { registerUser } from "./helpers";

// SPEC-design-v2.md: dark mode for everyone. Without a choice the page follows the device; the profile switch saves one.
test("the profile switch turns dark mode on and off and remembers it", async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: "light" });
  await registerUser(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/profile");
  const html = page.locator("html");
  const sw = page.getByTestId("theme-switch");
  await expect(sw).toHaveAttribute("aria-checked", "false");
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await sw.click();
  await expect(html).toHaveClass(/\bdark\b/);
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await expect.poll(async () => (await page.context().cookies()).find((c) => c.name === "theme")?.value).toBe("dark");
  await page.screenshot({ path: info.outputPath("profile-dark.png") });

  // Saved: another page, after a reload, still dark although the device is light.
  await page.goto("/orders");
  await expect(html).toHaveClass(/\bdark\b/);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(lightBg);

  await page.goto("/profile");
  await page.getByTestId("theme-switch").click();
  await expect(html).toHaveClass(/\blight\b/);
  // The page turns at once; the choice is saved when the server answers.
  await expect.poll(async () => (await page.context().cookies()).find((c) => c.name === "theme")?.value).toBe("light");
  await page.reload();
  await expect(html).toHaveClass(/\blight\b/);

  // A device in dark mode with no saved choice: the page follows it, and the switch says so.
  await page.context().clearCookies({ name: "theme" });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.getByTestId("theme-switch")).toHaveAttribute("aria-checked", "true");
});
