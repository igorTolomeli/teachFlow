import "server-only";

import type { ActiveStatus, Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "@/lib/database/prisma";

const studentSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  birthDate: true,
  notes: true,
  status: true,
  deactivatedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.StudentSelect;

export type StudentRow = Prisma.StudentGetPayload<{ select: typeof studentSelect }>;

export function findStudents(
  organizationId: string,
  filter: { status?: ActiveStatus; query?: string; phoneDigits?: string; take: number },
) {
  const search: Prisma.StudentWhereInput[] = [];
  if (filter.query) search.push({ name: { contains: filter.query, mode: "insensitive" } });
  if (filter.phoneDigits) search.push({ phone: { contains: filter.phoneDigits } });

  return prisma.student.findMany({
    where: {
      organizationId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(search.length ? { OR: search } : {}),
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: filter.take,
    select: studentSelect,
  });
}

export function countStudents(organizationId: string, status?: ActiveStatus) {
  return prisma.student.count({ where: { organizationId, ...(status ? { status } : {}) } });
}

export function findStudent(organizationId: string, id: string, db: Db = prisma) {
  return db.student.findFirst({ where: { id, organizationId }, select: studentSelect });
}

export function findStudentsByIds(organizationId: string, ids: string[], db: Db = prisma) {
  return db.student.findMany({
    where: { organizationId, id: { in: ids } },
    select: studentSelect,
  });
}

export function listStudentsForImport(organizationId: string) {
  return prisma.student.findMany({
    where: { organizationId },
    select: { id: true, name: true, phone: true, status: true },
    orderBy: { name: "asc" },
    take: 2000,
  });
}

export function findStudentsByPhones(organizationId: string, phones: string[], db: Db = prisma) {
  if (phones.length === 0) return Promise.resolve([]);
  return db.student.findMany({
    where: { organizationId, phone: { in: phones } },
    select: studentSelect,
  });
}

export function findStudentByPhone(organizationId: string, phone: string, db: Db = prisma) {
  return db.student.findUnique({
    where: { organizationId_phone: { organizationId, phone } },
    select: studentSelect,
  });
}

export function insertStudent(data: Prisma.StudentUncheckedCreateInput, db: Db = prisma) {
  return db.student.create({ data, select: studentSelect });
}

export function updateStudentRow(
  organizationId: string,
  id: string,
  data: Prisma.StudentUncheckedUpdateManyInput,
  db: Db = prisma,
) {
  return db.student.updateMany({ where: { id, organizationId }, data });
}
