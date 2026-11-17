import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { hashSecret } from "@/lib/hash";
import { type Result, err, ok } from "@/lib/result";
import { registerInput } from "./schemas";

export type RegisterError = "INVALID_INPUT" | "EMAIL_TAKEN";

export async function registerWithEmail(input: unknown): Promise<Result<{ userId: string }, RegisterError>> {
  const parsed = registerInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");
  const { email, password, name } = parsed.data;

  if (await db.user.findUnique({ where: { email }, select: { id: true } })) return err("EMAIL_TAKEN");

  try {
    const user = await db.user.create({ data: { email, name, passwordHash: await hashSecret(password) } });
    return ok({ userId: user.id });
  } catch (e) {
    // Lost a race with a concurrent registration for the same email.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return err("EMAIL_TAKEN");
    throw e;
  }
}
