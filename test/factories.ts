import { db } from "@/lib/db";
import { hashSecret } from "@/lib/hash";

let n = 0;

export async function createEmailUser(overrides: { email?: string; password?: string; name?: string } = {}) {
  n += 1;
  const password = overrides.password ?? "password123";
  const user = await db.user.create({
    data: {
      email: overrides.email ?? `user${n}@example.mn`,
      name: overrides.name ?? `User ${n}`,
      passwordHash: await hashSecret(password),
    },
  });
  return { user, password };
}

export async function createPhoneUser(phone = "+97688112233") {
  return db.user.create({ data: { phone, name: "Phone User" } });
}
