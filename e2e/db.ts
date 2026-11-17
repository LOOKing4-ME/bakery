import { execSync } from "node:child_process";

/** Runs SQL against the test database (.env.test). For setting up E2E state only. */
export function sql(query: string): void {
  execSync("pnpm dotenv run -q -f .env.test --override -- prisma db execute --stdin --schema prisma/schema.prisma", {
    input: query,
    stdio: ["pipe", "ignore", "inherit"],
  });
}
