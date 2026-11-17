import { randomUUID } from "node:crypto";
import { execSync } from "node:child_process";

/** Runs SQL against the test database (.env.test). For setting up E2E state only. */
export function sql(query: string): void {
  execSync("pnpm dotenv run -q -f .env.test --override -- prisma db execute --stdin --schema prisma/schema.prisma", {
    input: query,
    stdio: ["pipe", "ignore", "inherit"],
  });
}

/**
 * Gives a bakery the spec's example price list: sizes 1 кг (45,000) and 2 кг (80,000); a
 * single-choice "Амт" group (Ваниль +0, Шоколад +5,000); a multi-choice "Чимэглэл" group
 * (Цэцэг +15,000, Бичиг +3,000); minimum lead time 3 days.
 */
export function seedExamplePricing(slug: string): void {
  const id = () => `e2e${randomUUID().replace(/-/g, "")}`;
  const [flavour, decor] = [id(), id()];
  const bakery = `(SELECT "id" FROM "Bakery" WHERE "slug" = '${slug}')`;
  sql(`
    INSERT INTO "CakeSize" ("id","bakeryId","name","servings","basePrice","position") VALUES
      ('${id()}', ${bakery}, '1 кг', 8, 45000, 1),
      ('${id()}', ${bakery}, '2 кг', 16, 80000, 2);
    INSERT INTO "OptionGroup" ("id","bakeryId","name","multi","position") VALUES
      ('${flavour}', ${bakery}, 'Амт', false, 1),
      ('${decor}', ${bakery}, 'Чимэглэл', true, 2);
    INSERT INTO "CakeOption" ("id","groupId","name","extraPrice","position") VALUES
      ('${id()}', '${flavour}', 'Ваниль', 0, 1),
      ('${id()}', '${flavour}', 'Шоколад', 5000, 2),
      ('${id()}', '${decor}', 'Цэцэг', 15000, 1),
      ('${id()}', '${decor}', 'Бичиг', 3000, 2);
    INSERT INTO "StorefrontProfile" ("bakeryId","minLeadDays","eventTypes","deliveryDistricts","updatedAt")
      VALUES (${bakery}, 3, '{}', '{}', now())
      ON CONFLICT ("bakeryId") DO UPDATE SET "minLeadDays" = 3;
  `);
}
