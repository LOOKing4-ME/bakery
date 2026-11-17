import "dotenv/config";
import { db } from "@/lib/db";
import { seedAdmin, seedTestUser } from "@/modules/identity/admin-seed";

async function main() {
  const admin = await seedAdmin({
    email: process.env.SEED_ADMIN_EMAIL,
    password: process.env.SEED_ADMIN_PASSWORD,
  });
  if (!admin.ok) {
    console.error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (12+ characters) must be set.");
    process.exitCode = 1;
    return;
  }
  console.info(
    admin.value.created
      ? `Admin ${process.env.SEED_ADMIN_EMAIL} created.`
      : `Admin ${process.env.SEED_ADMIN_EMAIL} already exists; password left unchanged.`,
  );

  // Optional development customer (see .env.example). Never created in production.
  const phone = process.env.SEED_TEST_USER_PHONE;
  if (!phone) return;
  if (process.env.NODE_ENV === "production") {
    console.error("SEED_TEST_USER_* is ignored in production.");
    return;
  }
  const user = await seedTestUser({ phone, password: process.env.SEED_TEST_USER_PASSWORD });
  if (!user.ok) {
    console.error("SEED_TEST_USER_PHONE must be a Mongolian mobile and SEED_TEST_USER_PASSWORD 8+ characters.");
    process.exitCode = 1;
    return;
  }
  console.info(user.value.created ? `Test user ${phone} created.` : `Test user ${phone} already exists.`);
}

main().finally(() => db.$disconnect());
