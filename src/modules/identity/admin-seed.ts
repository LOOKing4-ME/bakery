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
