import "dotenv/config";
import { db } from "@/lib/db";
import { seedAdmin } from "@/modules/identity/admin-seed";

async function main() {
  const result = await seedAdmin({
    email: process.env.SEED_ADMIN_EMAIL,
    password: process.env.SEED_ADMIN_PASSWORD,
  });
  if (!result.ok) {
    console.error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (12+ characters) must be set.");
    process.exitCode = 1;
    return;
  }
  console.info(
    result.value.created
      ? `Admin ${process.env.SEED_ADMIN_EMAIL} created.`
      : `Admin ${process.env.SEED_ADMIN_EMAIL} already exists; password left unchanged.`,
  );
}

main().finally(() => db.$disconnect());
