import "server-only";

import { z } from "zod";

import type { OrganizationRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/database/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";

import type { Db } from "@/lib/database/prisma";
import { isUuid } from "@/lib/validation";

import {
  createOrganizationWithMember,
  findFirstMembership,
  findMemberById,
  findMembers,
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

export type Teacher = { membershipId: string; name: string; role: OrganizationRole };

/** Members who can teach lessons in the organization (every role, for now). */
export async function listTeachers(context: OrganizationContext): Promise<Teacher[]> {
  const members = await findMembers(context.organization.id);
  return members.map((member) => ({
    membershipId: member.id,
    name: member.user.name,
    role: member.role,
  }));
}

/**
 * Confirms the context membership still belongs to the organization.
 * Used when a mutation must persist the authenticated actor.
 */
export async function requireMembership(
  context: OrganizationContext,
  db: Db = prisma,
): Promise<Teacher> {
  const member = await findMemberById(context.organization.id, context.membershipId, db);
  if (!member) throw new NotFoundError("Organização não encontrada.");
  return { membershipId: member.id, name: member.user.name, role: member.role };
}

/** A teacher of the caller's organization; other organizations' ids are not found. */
export async function requireTeacher(
  context: OrganizationContext,
  membershipId: string,
  db: Db = prisma,
): Promise<Teacher> {
  const member = isUuid(membershipId)
    ? await findMemberById(context.organization.id, membershipId, db)
    : null;
  if (!member) {
    throw new ValidationError("Professor inválido.", {
      teacherMembershipId: ["Selecione um professor da organização."],
    });
  }
  return { membershipId: member.id, name: member.user.name, role: member.role };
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
