import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { OUTBOX_DIR } from "./outbox";

const withTestEnv = (cmd: string) => `pnpm dotenv run -q -f .env.test --override -- ${cmd}`;

// Every run starts from an empty test database, so queues and lists hold only this run's data
// (and per-IP limits from earlier runs are gone). Migrations stay.
const EMPTY_DATABASE = `
DO $$ DECLARE t text; BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') INTO t
  FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations';
  IF t IS NOT NULL THEN EXECUTE 'TRUNCATE ' || t || ' RESTART IDENTITY CASCADE'; END IF;
END $$;`;

/** Prepares the test database and outbox for a Playwright run (credentials from .env.test). */
export default async function globalSetup() {
  rmSync(OUTBOX_DIR, { recursive: true, force: true });
  rmSync(".uploads-test", { recursive: true, force: true });
  rmSync(".uploads-private-test", { recursive: true, force: true });
  execSync(withTestEnv("prisma db execute --stdin --schema prisma/schema.prisma"), {
    input: EMPTY_DATABASE,
    stdio: ["pipe", "ignore", "inherit"],
  });
  execSync(withTestEnv("tsx scripts/seed.ts"), { stdio: "inherit" });
  await warmUp();
}

// The dev server compiles a route on its first request. With two workers those compiles land in the middle of
// tests and push random steps past their timeouts, so compile every page once before the first test.
// A dummy session cookie gets past the middleware gate; the page then compiles and redirects to /login.
const ROUTES = [
  "/", "/login", "/register", "/forgot", "/b/warm-up", "/b/warm-up/cake", "/b/warm-up/order/products",
  "/dashboard", "/dashboard/bakery/new", "/dashboard/bakery/profile", "/dashboard/storefront",
  "/dashboard/storefront/fulfillment", "/dashboard/storefront/portfolio", "/dashboard/storefront/cake",
  "/dashboard/storefront/products", "/admin", "/admin/bakeries", "/admin/bakeries/warm-up",
  "/orders", "/orders/AAAA-2222", "/orders/media/AAAAAAAAAAAAAAAAAAAAAA.webp",
  "/dashboard/orders", "/dashboard/orders/AAAA-2222",
];

async function warmUp() {
  for (const path of ROUTES) {
    await fetch(`http://localhost:3100${path}`, { headers: { cookie: "session=warm-up" }, redirect: "manual" }).catch(() => {});
  }
}
