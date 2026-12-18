import "server-only";

import type { OrganizationRole, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/database/prisma";

type Db = typeof prisma | Prisma.TransactionClient;

const membershipWithOrganization = {
  id: true,
  role: true,
  userId: true,
  organization: { select: { id: true, name: true, timezone: true } },
} satisfies Prisma.OrganizationMembershipSelect;

export type MembershipWithOrganization = Prisma.OrganizationMembershipGetPayload<{
  select: typeof membershipWithOrganization;
}>;

export function findMembership(userId: string, organizationId: string, db: Db = prisma) {
  return db.organizationMembership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: membershipWithOrganization,
  });
}

/** Oldest membership first, so the default organization is stable. */
export function findFirstMembership(userId: string, db: Db = prisma) {
  return db.organizationMembership.findFirst({
    where: { userId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: membershipWithOrganization,
  });
}

/** Row lock that serializes onboarding requests from the same user. */
export async function lockUser(userId: string, db: Prisma.TransactionClient) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE
  `;
  return rows.length > 0;
}

export function findMembers(organizationId: string, db: Db = prisma) {
  return db.organizationMembership.findMany({
    where: { organizationId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, role: true, user: { select: { name: true } } },
  });
}

export function findMemberById(organizationId: string, membershipId: string, db: Db = prisma) {
  return db.organizationMembership.findFirst({
    where: { id: membershipId, organizationId },
    select: { id: true, role: true, user: { select: { name: true } } },
  });
}

export function createOrganizationWithMember(
  data: { name: string; timezone: string; userId: string; role: OrganizationRole },
  db: Db = prisma,
) {
  return db.organizationMembership.create({
    data: {
      role: data.role,
      user: { connect: { id: data.userId } },
      organization: { create: { name: data.name, timezone: data.timezone } },
    },
    select: membershipWithOrganization,
  });
}
