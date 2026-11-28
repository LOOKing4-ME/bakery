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
 * (Цэцэг +15,000, Бичиг +3,000); minimum lead time 3 days. Also ticks the cake-builder essentials
 * (round; 1 кг 45,000, 2 кг 80,000; 1 tier, 2 tiers +15,000 from 2 кг; Ваниль, Шоколад +5,000; white; flower +15,000).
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
  seedCakeChoices(slug);
}

/** Ticks the cake-builder essentials and a few extras (see seedExamplePricing), so «Өөрийн торт бүтээх» opens. */
export function seedCakeChoices(slug: string): void {
  const id = () => `e2e${randomUUID().replace(/-/g, "")}`;
  const bakery = `(SELECT "id" FROM "Bakery" WHERE "slug" = '${slug}')`;
  sql(`
    INSERT INTO "CakeChoice" ("id","bakeryId","kind","key","price","minGrams","position","updatedAt") VALUES
      ('${id()}', ${bakery}, 'shape', 'round', 0, NULL, 0, now()),
      ('${id()}', ${bakery}, 'size', '1kg', 45000, NULL, 0, now()),
      ('${id()}', ${bakery}, 'size', '2kg', 80000, NULL, 1, now()),
      ('${id()}', ${bakery}, 'tier', '1', 0, NULL, 0, now()),
      ('${id()}', ${bakery}, 'tier', '2', 15000, 2000, 1, now()),
      ('${id()}', ${bakery}, 'flavor', 'vanilla', 0, NULL, 0, now()),
      ('${id()}', ${bakery}, 'flavor', 'chocolate', 5000, NULL, 1, now()),
      ('${id()}', ${bakery}, 'color', 'white', 0, NULL, 0, now()),
      ('${id()}', ${bakery}, 'decoration', 'flower', 15000, NULL, 0, now());
  `);
}

/**
 * A custom-cake request from the user with phone `customerE164` to bakery `slug`, as O3's form would
 * store it (2 кг + Цэцэг, estimate 95,000₮, pickup, ten days ahead). Returns the order code.
 */
export function seedCustomOrder(slug: string, customerE164: string, code: string): string {
  // Same alphabet as src/modules/custom-order/code.ts (no 0/O, 1/I/L): a bad code would only show up as a 404 later.
  if (!/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(code)) throw new Error(`not an order code: ${code}`);
  const estimate = JSON.stringify({ sizeName: "2 кг", base: 80000, lines: [{ group: "Чимэглэл", label: "Цэцэг", amount: 15000 }], total: 95000 });
  sql(`
    INSERT INTO "Order" ("id","code","bakeryId","customerId","kind","status","eventDate","fulfillment","deliveryFee","estimate","note","referenceKeys","updatedAt")
    VALUES ('e2e${randomUUID().replace(/-/g, "")}', '${code}', (SELECT "id" FROM "Bakery" WHERE "slug" = '${slug}'),
      (SELECT "id" FROM "User" WHERE "phone" = '${customerE164}'), 'custom', 'requested', (now() + interval '10 days')::date,
      'pickup', 0, '${estimate}'::jsonb, 'Ягаан өнгөтэй', '{}', now());
  `);
  return code;
}

/** Two ready-made products for bakery `slug`: Эклер (4,000₮, same day) and Алимны бялуу (35,000₮, 2 days ahead). */
export function seedProducts(slug: string): void {
  const id = () => `e2e${randomUUID().replace(/-/g, "")}`;
  const bakery = `(SELECT "id" FROM "Bakery" WHERE "slug" = '${slug}')`;
  sql(`
    INSERT INTO "Product" ("id","bakeryId","name","price","leadDays","imageKeys","position") VALUES
      ('${id()}', ${bakery}, 'Эклер', 4000, 0, '{}', 1),
      ('${id()}', ${bakery}, 'Алимны бялуу', 35000, 2, '{}', 2);
  `);
}

/**
 * An open bakery straight in the database, with one product photo, so it can be shown and featured.
 * Its owner cannot sign in (no password); for pages that only need the bakery to exist. Returns the slug.
 */
export function seedOpenBakery(name: string, district = "khan_uul"): string {
  const tag = randomUUID().replace(/-/g, "").slice(0, 10);
  const slug = `open-${tag}`;
  const [user, bakery] = [`e2eu${tag}`, `e2eb${tag}`];
  sql(`
    INSERT INTO "User" ("id","phone","name") VALUES ('${user}', '+9768${tag.replace(/\D/g, "").padEnd(7, "1").slice(0, 7)}', 'Эзэн ${tag}');
    INSERT INTO "Bakery" ("id","ownerId","name","slug","phone","status","updatedAt") VALUES ('${bakery}', '${user}', '${name}', '${slug}', '+97699112233', 'approved', now());
    INSERT INTO "StorefrontProfile" ("bakeryId","district","eventTypes","deliveryDistricts","updatedAt") VALUES ('${bakery}', '${district}', '{}', '{}', now());
    INSERT INTO "Product" ("id","bakeryId","name","price","leadDays","imageKeys","position") VALUES ('e2ep${tag}', '${bakery}', 'Торт', 50000, 1, '{"${slug}.webp"}', 1);
  `);
  return slug;
}
