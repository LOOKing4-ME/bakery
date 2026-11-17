import { execSync } from "node:child_process";

const withTestEnv = (cmd: string) => `pnpm dotenv run -q -f .env.test --override -- ${cmd}`;

/** Prepares the test database for a Playwright run (credentials from .env.test). */
export default function globalSetup() {
  // Repeated local runs would otherwise hit the per-IP login limit (all requests come from localhost).
  execSync(withTestEnv("prisma db execute --stdin --schema prisma/schema.prisma"), { input: 'TRUNCATE "RateLimit";', stdio: ["pipe", "ignore", "inherit"] });
  execSync(withTestEnv("tsx scripts/seed.ts"), { stdio: "inherit" });
}
