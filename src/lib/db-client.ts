import type { Prisma, PrismaClient } from "@prisma/client";

/** Either the shared client or a transaction, so module functions can join a caller's transaction. */
export type DbClient = PrismaClient | Prisma.TransactionClient;
