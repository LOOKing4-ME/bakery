import { defineConfig, devices } from "@playwright/test";
import { OUTBOX_DIR } from "./e2e/outbox";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  // The dev server compiles each route on first request, which can exceed the 5 s default.
  expect: { timeout: 10_000 },
  // Journey tests (two browsers, CLI calls, first-request compiles) can pass 30 s on a busy machine.
  timeout: 60_000,
  use: { baseURL: "http://localhost:3100", trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm dotenv run -q -f .env.test --override -- next dev -p 3100",
    url: "http://localhost:3100",
    reuseExistingServer: false,
    timeout: 120_000,
    // Not in .env.test, so --override leaves it alone: the server writes SMS/email where tests can read them.
    env: { OUTBOX_DIR, NEXT_DIST_DIR: ".next-e2e" }, // own build folder: runs beside `pnpm dev`
  },
});
