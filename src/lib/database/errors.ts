import { Prisma } from "@/generated/prisma/client";

/** Unique constraint violation (the database is the final guard against duplicates). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
