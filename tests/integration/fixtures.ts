import { randomUUID } from "node:crypto";

import { expect } from "vitest";

import { prisma } from "@/lib/database/prisma";
import { DomainError } from "@/lib/errors";
import { addDays, toLocalDate, type LocalDate } from "@/lib/local-time";
import { createLocation, createModality, createService } from "@/modules/catalog/catalog.service";
import {
  createOrganizationForOwner,
  type OrganizationContext,
} from "@/modules/organizations/organization.service";
import { createStudent } from "@/modules/students/student.service";

/**
 * Domain fixtures. Users are inserted directly (Better Auth sign-up is covered
 * by auth tests and rate limited); organizations go through the real service.
 */
export async function createTenant(name: string): Promise<OrganizationContext> {
  const user = await prisma.user.create({
    data: { name: `Professor ${name}`, email: `prof-${randomUUID()}@example.com` },
  });
  const { context } = await createOrganizationForOwner(user.id, { name });
  return context;
}

/** A second member who can teach in the organization. */
export async function addTeacher(context: OrganizationContext, name: string) {
  const user = await prisma.user.create({
    data: { name, email: `prof-${randomUUID()}@example.com` },
  });
  const membership = await prisma.organizationMembership.create({
    data: { organizationId: context.organization.id, userId: user.id, role: "OWNER" },
  });
  return membership.id;
}

export async function createCatalog(context: OrganizationContext) {
  const modality = await createModality(context, { name: "Futevôlei" });
  const group = await createService(context, {
    modalityId: modality.id,
    name: "Aula coletiva",
    format: "GROUP",
    durationMinutes: 60,
    capacity: 4,
    price: "80,00",
  });
  const individual = await createService(context, {
    modalityId: modality.id,
    name: "Aula individual",
    format: "INDIVIDUAL",
    durationMinutes: 60,
    price: "150",
  });
  const location = await createLocation(context, { name: "Arena Leblon" });
  const otherLocation = await createLocation(context, { name: "Quadra 2" });
  return { modality, group, individual, location, otherLocation };
}

let phoneSequence = 0;

export function nextPhone() {
  phoneSequence += 1;
  return `(21) 9${String(phoneSequence).padStart(8, "0")}`;
}

export function addStudent(context: OrganizationContext, name: string) {
  return createStudent(context, { name, phone: nextPhone() });
}

/** Local date `offset` days from today in the organization's time zone. */
export function localDay(context: OrganizationContext, offset: number): LocalDate {
  return addDays(toLocalDate(new Date(), context.organization.timezone), offset);
}

/** Asserts a rejected promise carries a domain error with the given code. */
export async function expectDomainError(promise: Promise<unknown>, code: string) {
  const error: unknown = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof DomainError)) {
    throw new Error(`Esperava DomainError ${code}, recebeu ${String(error)}`);
  }
  expect(error.code).toBe(code);
  return error;
}
