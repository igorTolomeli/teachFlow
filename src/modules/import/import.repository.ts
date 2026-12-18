import "server-only";

import type { ImportEntity, Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "@/lib/database/prisma";

export function findImportKeys(organizationId: string, db: Db = prisma) {
  return db.importKey.findMany({
    where: { organizationId },
    select: { entity: true, externalKey: true, domainId: true },
  });
}

export function insertImportKey(
  data: {
    organizationId: string;
    entity: ImportEntity;
    externalKey: string;
    domainId: string;
    batchId: string;
  },
  db: Db,
) {
  return db.importKey.create({ data, select: { id: true } });
}

export function insertImportBatch(
  data: {
    organizationId: string;
    createdByMembershipId: string;
    fileName: string;
    contentHash: string;
    status: "COMPLETED" | "FAILED";
    report: Prisma.InputJsonValue;
  },
  db: Db = prisma,
) {
  return db.importBatch.create({ data, select: { id: true } });
}
