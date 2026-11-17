import { z } from "zod";
import { db } from "@/lib/db";
import { hashSecret } from "@/lib/hash";
import { type Result, err, ok } from "@/lib/result";
import { emailSchema } from "./schemas";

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
