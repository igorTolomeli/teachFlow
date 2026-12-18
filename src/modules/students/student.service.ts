import "server-only";

import type { ActiveStatus } from "@/generated/prisma/client";
import { isUniqueViolation } from "@/lib/database/errors";
import { prisma, type Db } from "@/lib/database/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { fromDateOnly, toDateOnly } from "@/lib/local-time";
import { isUuid, parseInput } from "@/lib/validation";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import { normalizePhone } from "./phone";
import {
  countStudents,
  findStudent,
  findStudentByPhone as findStudentRowByPhone,
  findStudentsByPhones,
  listStudentsForImport,
  findStudents,
  findStudentsByIds,
  insertStudent,
  updateStudentRow,
  type StudentRow,
} from "./student.repository";
import { studentFilterSchema, studentInputSchema } from "./student.schemas";

export type Student = Omit<StudentRow, "birthDate"> & { birthDate: string | null };

const LIST_LIMIT = 200;

function toStudent(row: StudentRow): Student {
  return { ...row, birthDate: row.birthDate ? fromDateOnly(row.birthDate) : null };
}

function orgId(context: OrganizationContext) {
  return context.organization.id;
}

async function phoneTaken(
  context: OrganizationContext,
  phone: string,
  exceptId?: string,
  db: Db = prisma,
) {
  const owner = await findStudentRowByPhone(orgId(context), phone, db);
  if (!owner || owner.id === exceptId) return;
  const message =
    owner.status === "ACTIVE"
      ? `Este telefone já pertence a ${owner.name}.`
      : `Este telefone já pertence a ${owner.name} (inativo). Reative o cadastro existente.`;
  throw new ValidationError(message, { phone: [message] });
}

export async function listStudents(context: OrganizationContext, filter: unknown = {}) {
  const { query, status } = parseInput(studentFilterSchema, filter);
  const digits = query?.replace(/\D/g, "") ?? "";
  const rows = await findStudents(orgId(context), {
    status: status === "ALL" ? undefined : status,
    query,
    phoneDigits: digits.length >= 4 ? digits : undefined,
    take: LIST_LIMIT,
  });
  return { students: rows.map(toStudent), limited: rows.length === LIST_LIMIT };
}

export function countStudentsByStatus(context: OrganizationContext, status?: ActiveStatus) {
  return countStudents(orgId(context), status);
}

export async function getStudent(
  context: OrganizationContext,
  id: string,
  db: Db = prisma,
): Promise<Student> {
  const row = isUuid(id) ? await findStudent(orgId(context), id, db) : null;
  if (!row) throw new NotFoundError("Aluno não encontrado.");
  return toStudent(row);
}

/**
 * Identifies a student by phone inside the organization (any format typed by
 * a person or received from a provider). Returns null when there is no match.
 */
export async function listStudentsForMatching(context: OrganizationContext) {
  return listStudentsForImport(orgId(context));
}

export async function findStudentsMatchingPhones(context: OrganizationContext, phones: string[]) {
  const unique = [...new Set(phones)].slice(0, 400);
  const rows = await findStudentsByPhones(orgId(context), unique);
  return rows.map(toStudent);
}

export async function findStudentByPhone(
  context: OrganizationContext,
  phone: string,
): Promise<Student | null> {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;
  const row = await findStudentRowByPhone(orgId(context), normalized);
  return row ? toStudent(row) : null;
}

export async function createStudent(context: OrganizationContext, input: unknown, db: Db = prisma) {
  const data = parseInput(studentInputSchema, input, "Revise os dados do aluno.");
  await phoneTaken(context, data.phone, undefined, db);
  try {
    const row = await insertStudent(
      {
        organizationId: orgId(context),
        ...data,
        birthDate: data.birthDate ? toDateOnly(data.birthDate) : null,
      },
      db,
    );
    return toStudent(row);
  } catch (error) {
    if (isUniqueViolation(error)) await phoneTaken(context, data.phone, undefined, db);
    throw error;
  }
}

export async function updateStudent(context: OrganizationContext, id: string, input: unknown) {
  await getStudent(context, id);
  const data = parseInput(studentInputSchema, input, "Revise os dados do aluno.");
  await phoneTaken(context, data.phone, id);
  try {
    await updateStudentRow(orgId(context), id, {
      ...data,
      birthDate: data.birthDate ? toDateOnly(data.birthDate) : null,
    });
  } catch (error) {
    if (isUniqueViolation(error)) await phoneTaken(context, data.phone, id);
    throw error;
  }
  return getStudent(context, id);
}

/**
 * Low-level status change. Deactivation with its side effects (ending
 * enrollments and future bookings) is orchestrated by the classes module.
 */
export async function setStudentStatus(
  context: OrganizationContext,
  id: string,
  status: ActiveStatus,
  db: Db = prisma,
) {
  const updated = await updateStudentRow(
    orgId(context),
    id,
    { status, deactivatedAt: status === "INACTIVE" ? new Date() : null },
    db,
  );
  if (updated.count === 0) throw new NotFoundError("Aluno não encontrado.");
}

/** Students of the organization by id; unknown or foreign ids are rejected. */
export async function requireStudents(
  context: OrganizationContext,
  ids: string[],
  options: { db?: Db; activeOnly?: boolean } = {},
): Promise<Student[]> {
  const unique = [...new Set(ids)];
  if (unique.some((id) => !isUuid(id))) {
    throw new ValidationError("Aluno inválido.", { studentIds: ["Selecione alunos válidos."] });
  }
  const rows = unique.length
    ? await findStudentsByIds(orgId(context), unique, options.db ?? prisma)
    : [];
  if (rows.length !== unique.length) {
    throw new ValidationError("Aluno inválido.", { studentIds: ["Selecione alunos válidos."] });
  }
  if (options.activeOnly) {
    const inactive = rows.find((row) => row.status !== "ACTIVE");
    if (inactive) {
      throw new ValidationError(`${inactive.name} está inativo.`, {
        studentIds: [`${inactive.name} está inativo. Reative o cadastro antes.`],
      });
    }
  }
  return rows.map(toStudent);
}
