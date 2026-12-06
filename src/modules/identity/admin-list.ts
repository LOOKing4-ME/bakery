import type { BakeryStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export const ADMIN_PAGE_SIZE = 20;

export type AdminQueue = "review" | "reverify";

export type AdminBakeryRow = {
  id: string;
  slug: string;
  name: string;
  status: BakeryStatus;
  bankVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/** The two admin to-do queues: new bakeries waiting for review, and approved ones whose bank details changed. */
const QUEUES: Record<AdminQueue, Prisma.BakeryWhereInput> = {
  review: { status: "pending" },
  reverify: { status: "approved", bankVerified: false },
};

export async function adminQueueCounts(): Promise<Record<AdminQueue, number>> {
  const [review, reverify] = await Promise.all([
    db.bakery.count({ where: QUEUES.review }),
    db.bakery.count({ where: QUEUES.reverify }),
  ]);
  return { review, reverify };
}

/**
 * Bakeries for the admin area. Queues list the oldest first (first come, first served);
 * the full list is newest first and can be narrowed by status and a name/slug search.
 */
export async function listBakeriesForAdmin(filter: {
  queue?: AdminQueue;
  status?: BakeryStatus;
  q?: string;
  page?: number;
}) {
  const page = Math.max(1, Math.floor(filter.page ?? 1));
  const q = filter.q?.trim().slice(0, 80);
  const where: Prisma.BakeryWhereInput = filter.queue
    ? QUEUES[filter.queue]
    : {
        ...(filter.status ? { status: filter.status } : {}),
        ...(q
          ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q.toLowerCase() } }] }
          : {}),
      };

  const [total, items] = await Promise.all([
    db.bakery.count({ where }),
    db.bakery.findMany({
      where,
      orderBy: [{ createdAt: filter.queue ? "asc" : "desc" }, { id: "asc" }],
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      select: { id: true, slug: true, name: true, status: true, bankVerified: true, createdAt: true, updatedAt: true },
    }),
  ]);
  return { items: items as AdminBakeryRow[], total, page, pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) };
}
