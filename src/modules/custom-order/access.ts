import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { isImageKey } from "@/lib/images/store";
import { normalizeOrderCode } from "./code";
import { expireIfDue } from "./expiry";

/** Who is looking: the signed-in user as identity's SessionUser describes them. */
export type Viewer = { id: string; bakeryId: string | null; roles: readonly string[] };
export type OrderRole = "customer" | "baker";

const detail = {
  bakery: { select: { name: true, slug: true, address: true } },
  customer: { select: { name: true, avatarKey: true } },
  currentQuote: true,
  items: true,
  events: { orderBy: { at: "asc" } },
} satisfies Prisma.OrderInclude;

export type OrderDetail = Prisma.OrderGetPayload<{ include: typeof detail }>;

/** The viewer's part in an order, or null when they have none (admins included: V1 has no admin order pages). */
export function roleIn(order: { customerId: string; bakeryId: string }, viewer: Viewer): OrderRole | null {
  if (order.customerId === viewer.id) return "customer";
  if (viewer.bakeryId && order.bakeryId === viewer.bakeryId) return "baker";
  return null;
}

/**
 * An order as one of its two participants sees it, or null — callers answer 404, never 403, so a
 * stranger cannot tell whether a code exists. A due open order is expired here first (lazy expiry).
 */
export async function loadOrderFor(
  viewer: Viewer,
  rawCode: string,
  now: Date = new Date(),
): Promise<{ as: OrderRole; order: OrderDetail } | null> {
  const code = normalizeOrderCode(rawCode);
  if (!code) return null;
  const found = await db.order.findUnique({ where: { code } });
  if (!found) return null;
  const as = roleIn(found, viewer);
  if (!as) return null;

  await expireIfDue(found, now);
  const order = await db.order.findUniqueOrThrow({ where: { id: found.id }, include: detail });
  return { as, order };
}

/** Whether the viewer may see a private order photo (reference, chat or dispute): the two participants, or an admin when disputed. */
export async function canViewOrderImage(viewer: Viewer | null, key: string): Promise<boolean> {
  if (!viewer || !isImageKey(key)) return false;
  const order = await db.order.findFirst({
    where: {
      OR: [
        { referenceKeys: { has: key } },
        { messages: { some: { imageKeys: { has: key } } } },
        { dispute: { imageKeys: { has: key } } },
      ],
    },
    select: { customerId: true, bakeryId: true, dispute: { select: { id: true } } },
  });
  if (!order) return false;
  // Admins see an order's private photos only once it is disputed (SPEC-platform-admin.md).
  return roleIn(order, viewer) !== null || (viewer.roles.includes("admin") && order.dispute !== null);
}
