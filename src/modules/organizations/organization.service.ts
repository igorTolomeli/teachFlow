import "server-only";

import { z } from "zod";

import type { OrganizationRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/database/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";

import {
  createOrganizationWithMember,
  findFirstMembership,
  findMembership,
  lockUser,
  type MembershipWithOrganization,
} from "./organization.repository";
import { createOrganizationSchema } from "./organization.schemas";

/**
 * Authorization scope for every tenant-bound operation. Built only on the
 * server from the authenticated user id and a verified membership.
 */
export type OrganizationContext = {
  userId: string;
  membershipId: string;
  role: OrganizationRole;
  organization: { id: string; name: string; timezone: string };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toContext(membership: MembershipWithOrganization): OrganizationContext {
  return {
    userId: membership.userId,
    membershipId: membership.id,
    role: membership.role,
    organization: membership.organization,
  };
}

/**
 * Onboarding: creates the user's organization and OWNER membership atomically.
 * Idempotent per user — repeated or concurrent submissions return the existing
 * organization instead of creating a second one.
 */
export async function createOrganizationForOwner(userId: string, input: unknown) {
  const parsed = createOrganizationSchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      "Revise os dados da organização.",
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  return prisma.$transaction(async (tx) => {
    if (!(await lockUser(userId, tx))) {
      throw new NotFoundError("Usuário não encontrado.");
    }

    const existing = await findFirstMembership(userId, tx);
    if (existing) {
      return { context: toContext(existing), created: false };
    }

    const membership = await createOrganizationWithMember(
      { ...parsed.data, userId, role: "OWNER" },
      tx,
    );
    return { context: toContext(membership), created: true };
  });
}

/**
 * Resolves the organization the user may act on. A requested organization id
 * (from a URL, header or body) is never trusted: it is honored only when the
 * user holds a membership in it. Returns null when there is no access.
 */
export async function resolveOrganizationContext(
  userId: string,
  requestedOrganizationId?: string | null,
): Promise<OrganizationContext | null> {
  if (requestedOrganizationId != null) {
    if (!UUID.test(requestedOrganizationId)) return null;
    const membership = await findMembership(userId, requestedOrganizationId);
    return membership ? toContext(membership) : null;
  }

  const membership = await findFirstMembership(userId);
  return membership ? toContext(membership) : null;
}

/** Same as resolveOrganizationContext, but fails with NotFoundError (no existence leak). */
export async function requireOrganizationAccess(
  userId: string,
  requestedOrganizationId?: string | null,
): Promise<OrganizationContext> {
  const context = await resolveOrganizationContext(userId, requestedOrganizationId);
  if (!context) throw new NotFoundError("Organização não encontrada.");
  return context;
}
