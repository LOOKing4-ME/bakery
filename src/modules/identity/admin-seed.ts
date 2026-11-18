import { z } from "zod";
import { db } from "@/lib/db";
import { hashSecret } from "@/lib/hash";
import { type Result, err, ok } from "@/lib/result";
import { emailSchema, phoneSchema } from "./schemas";

// Admins can only be created here (seed/CLI); there is deliberately no web route for it.
const seedInput = z.object({
  email: emailSchema,
  password: z.string().min(12).max(128),
  name: z.string().trim().min(1).max(80).default("Admin"),
});

/** Creates the admin, or promotes an existing user with that email. Never overwrites a password. */
export async function seedAdmin(input: {
  email?: string;
  password?: string;
  name?: string;
}): Promise<Result<{ created: boolean }, "INVALID_INPUT">> {
  const parsed = seedInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { email, password, name } = parsed.data;

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    if (!existing.isAdmin) await db.user.update({ where: { id: existing.id }, data: { isAdmin: true } });
    return ok({ created: false });
  }

  await db.user.create({ data: { email, name, isAdmin: true, passwordHash: await hashSecret(password) } });
  return ok({ created: true });
}

const testUserInput = z.object({
  phone: phoneSchema,
  password: z.string().min(8).max(128),
  name: z.string().trim().min(1).max(80).default("Тест Хэрэглэгч"),
});

/**
 * Development only: a ready-to-use customer with a phone and password, so the app can be tried
 * without receiving an SMS. Idempotent; never overwrites an existing password.
 */
export async function seedTestUser(input: {
  phone?: string;
  password?: string;
  name?: string;
}): Promise<Result<{ created: boolean }, "INVALID_INPUT">> {
  const parsed = testUserInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { phone, password, name } = parsed.data;

  if (await db.user.findUnique({ where: { phone }, select: { id: true } })) return ok({ created: false });
  await db.user.create({ data: { phone, name, passwordHash: await hashSecret(password) } });
  return ok({ created: true });
}

export type SetAdminError = "INVALID_INPUT" | "NOT_FOUND" | "LAST_ADMIN";

/**
 * Grants or revokes admin for a registered user, found by email or phone (CLI only).
 * The last admin cannot be removed, so the platform is never left without one.
 */
export async function setAdmin(
  identifier: string,
  isAdmin: boolean,
): Promise<Result<{ name: string; changed: boolean }, SetAdminError>> {
  const id = identifier.trim();
  const where = id.includes("@") ? emailSchema.safeParse(id) : phoneSchema.safeParse(id);
  if (!where.success) return err("INVALID_INPUT");
  const key = id.includes("@") ? { email: where.data } : { phone: where.data };

  // Serializable, so two admins removing each other at once cannot both succeed.
  return db.$transaction(
    async (tx) => {
      const user = await tx.user.findUnique({ where: key, select: { id: true, name: true, isAdmin: true } });
      if (!user) return err("NOT_FOUND");
      if (user.isAdmin === isAdmin) return ok({ name: user.name, changed: false });
      if (!isAdmin && (await tx.user.count({ where: { isAdmin: true } })) <= 1) return err("LAST_ADMIN");
      await tx.user.update({ where: { id: user.id }, data: { isAdmin } });
      return ok({ name: user.name, changed: true });
    },
    { isolationLevel: "Serializable" },
  );
}
