import { db } from "@/lib/db";
import { hashSecret } from "@/lib/hash";

let n = 0;

/** A registered user (phone verified, password set, optional email). */
export async function createUser(
  overrides: { phone?: string | null; email?: string | null; password?: string; name?: string } = {},
) {
  n += 1;
  const password = overrides.password ?? "password123";
  const user = await db.user.create({
    data: {
      phone: overrides.phone === undefined ? `+9769${String(n).padStart(7, "0")}` : overrides.phone,
      email: overrides.email === undefined ? `user${n}@example.mn` : overrides.email,
      name: overrides.name ?? `User ${n}`,
      passwordHash: await hashSecret(password),
    },
  });
  return { user, password };
}

/** A user from an older flow with no password (must not be able to log in). */
export async function createPasswordlessUser(phone = "+97688112233") {
  return db.user.create({ data: { phone, name: "No Password" } });
}
