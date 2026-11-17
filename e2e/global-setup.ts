import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { OUTBOX_DIR } from "./outbox";

const withTestEnv = (cmd: string) => `pnpm dotenv run -q -f .env.test --override -- ${cmd}`;

/** Prepares the test database and outbox for a Playwright run (credentials from .env.test). */
export default function globalSetup() {
  rmSync(OUTBOX_DIR, { recursive: true, force: true });
  // Repeated local runs would otherwise hit per-IP limits (all requests come from localhost).
  execSync(withTestEnv("prisma db execute --stdin --schema prisma/schema.prisma"), {
    input: 'TRUNCATE "RateLimit";',
    stdio: ["pipe", "ignore", "inherit"],
  });
  execSync(withTestEnv("tsx scripts/seed.ts"), { stdio: "inherit" });
}
