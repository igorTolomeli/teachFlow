import "server-only";

import type { Prisma } from "@/generated/prisma/client";

/**
 * Transaction-scoped advisory locks that serialize writers competing for the
 * same resources (e.g. `teacher:<id>`, `location:<id>`, `student:<id>`).
 * Keys are deduplicated and taken in a fixed order to avoid deadlocks; locks
 * are released automatically on commit or rollback.
 */
export async function lockResources(tx: Prisma.TransactionClient, keys: Iterable<string>) {
  for (const key of [...new Set(keys)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }
}
