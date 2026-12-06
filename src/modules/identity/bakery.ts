import { type Bakery, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { type Result, err, ok } from "@/lib/result";
import { normalizePhone } from "./phone";
import { nameSchema } from "./schemas";
import { type SlugError, checkSlug } from "./slug";

export type OpenBakeryError = "INVALID_INPUT" | "INVALID_PHONE" | SlugError | "SLUG_TAKEN" | "ALREADY_OWNER";

const openInput = z.object({ name: nameSchema, slug: z.string(), phone: z.string(), delivers: z.enum(["yes", "no"]).optional(), customCakes: z.enum(["yes", "no"]).optional() });

/** Step 1 of opening a bakery: name, address, contact phone and whether it delivers. The bakery starts as a draft. */
export async function openBakery(userId: string, input: unknown): Promise<Result<Bakery, OpenBakeryError>> {
  const parsed = openInput.safeParse(input);
  if (!parsed.success) return err("INVALID_INPUT");

  const slug = checkSlug(parsed.data.slug);
  if (!slug.ok) return slug;
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) return err("INVALID_PHONE");

  if (await db.bakery.findUnique({ where: { ownerId: userId }, select: { id: true } })) return err("ALREADY_OWNER");
  if (await db.bakery.findUnique({ where: { slug: slug.value }, select: { id: true } })) return err("SLUG_TAKEN");

  try {
    const bakery = await db.bakery.create({
      data: {
        ownerId: userId,
        name: parsed.data.name,
        slug: slug.value,
        phone,
        status: "draft",
        // Only the owner's answer. Customers are offered delivery once a fee and districts are set (storefront).
        ...(parsed.data.delivers || parsed.data.customCakes
          ? {
              storefront: {
                create: {
                  ...(parsed.data.delivers ? { deliveryWanted: parsed.data.delivers === "yes" } : {}),
                  ...(parsed.data.customCakes ? { customCakes: parsed.data.customCakes === "yes" } : {}),
                },
              },
            }
          : {}),
      },
    });
    return ok(bakery);
  } catch (e) {
    // Lost a race: same slug from someone else, or a double submit by this user.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return err(String(e.meta?.target ?? "").includes("ownerId") ? "ALREADY_OWNER" : "SLUG_TAKEN");
    }
    throw e;
  }
}

export async function getOwnedBakery(userId: string) {
  return db.bakery.findUnique({ where: { ownerId: userId } });
}
