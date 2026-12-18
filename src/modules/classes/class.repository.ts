import "server-only";

import type { ClassStatus, Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "@/lib/database/prisma";

const classSelect = {
  id: true,
  name: true,
  description: true,
  capacity: true,
  durationMinutes: true,
  startDate: true,
  endDate: true,
  status: true,
  generatedUntil: true,
  endedAt: true,
  createdAt: true,
  updatedAt: true,
  serviceId: true,
  modalityId: true,
  locationId: true,
  teacherMembershipId: true,
  service: { select: { id: true, name: true, format: true } },
  modality: { select: { id: true, name: true } },
  location: { select: { id: true, name: true } },
  teacher: { select: { id: true, user: { select: { name: true } } } },
  schedules: {
    select: { weekday: true, startMinute: true },
    orderBy: [{ weekday: "asc" }, { startMinute: "asc" }],
  },
  _count: { select: { enrollments: { where: { status: "ACTIVE" } } } },
} satisfies Prisma.ClassSelect;

const enrollmentSelect = {
  id: true,
  classId: true,
  studentId: true,
  status: true,
  startDate: true,
  endDate: true,
  endedAt: true,
  endReason: true,
  createdAt: true,
  student: { select: { id: true, name: true, phone: true, status: true } },
  class: { select: { id: true, name: true, status: true } },
} satisfies Prisma.ClassEnrollmentSelect;

export type ClassRow = Prisma.ClassGetPayload<{ select: typeof classSelect }>;
export type EnrollmentRow = Prisma.ClassEnrollmentGetPayload<{ select: typeof enrollmentSelect }>;

export function findClasses(organizationId: string, status?: ClassStatus) {
  return prisma.class.findMany({
    where: { organizationId, ...(status ? { status } : {}) },
    orderBy: [{ status: "asc" }, { name: "asc" }, { id: "asc" }],
    select: classSelect,
  });
}

export function countClasses(organizationId: string, status?: ClassStatus) {
  return prisma.class.count({ where: { organizationId, ...(status ? { status } : {}) } });
}

export function findClass(organizationId: string, id: string, db: Db = prisma) {
  return db.class.findFirst({ where: { id, organizationId }, select: classSelect });
}

/** Row lock that serializes enrollments, schedule changes and generation of a class. */
export async function lockClass(tx: Prisma.TransactionClient, organizationId: string, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM classes
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
    FOR UPDATE
  `;
  return rows.length > 0;
}

export function insertClass(
  tx: Prisma.TransactionClient,
  data: Omit<Prisma.ClassUncheckedCreateInput, "schedules">,
  schedules: { weekday: number; startMinute: number }[],
) {
  return tx.class.create({
    data: { ...data, schedules: { createMany: { data: schedules } } },
    select: { id: true },
  });
}

export function updateClassRow(
  db: Db,
  organizationId: string,
  id: string,
  data: Prisma.ClassUncheckedUpdateManyInput,
) {
  return db.class.updateMany({ where: { id, organizationId }, data });
}

export async function replaceSchedules(
  tx: Prisma.TransactionClient,
  classId: string,
  schedules: { weekday: number; startMinute: number }[],
) {
  await tx.classSchedule.deleteMany({ where: { classId } });
  await tx.classSchedule.createMany({ data: schedules.map((slot) => ({ ...slot, classId })) });
}

export function countActiveEnrollments(db: Db, classId: string) {
  return db.classEnrollment.count({ where: { classId, status: "ACTIVE" } });
}

export function findEnrollments(
  db: Db,
  organizationId: string,
  filter: { classId?: string; studentId?: string; status?: "ACTIVE" | "ENDED" },
) {
  return db.classEnrollment.findMany({
    where: {
      organizationId,
      ...(filter.classId ? { classId: filter.classId } : {}),
      ...(filter.studentId ? { studentId: filter.studentId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
    },
    orderBy: [{ status: "asc" }, { student: { name: "asc" } }, { startDate: "desc" }],
    select: enrollmentSelect,
  });
}

export function findEnrollment(db: Db, organizationId: string, id: string) {
  return db.classEnrollment.findFirst({ where: { id, organizationId }, select: enrollmentSelect });
}

export function findActiveEnrollment(db: Db, classId: string, studentId: string) {
  return db.classEnrollment.findFirst({
    where: { classId, studentId, status: "ACTIVE" },
    select: { id: true },
  });
}

export function insertEnrollment(db: Db, data: Prisma.ClassEnrollmentUncheckedCreateInput) {
  return db.classEnrollment.create({ data, select: { id: true } });
}

export function endEnrollmentRows(
  db: Db,
  organizationId: string,
  where: { id?: string; classId?: string; studentId?: string },
  data: { endDate: Date; reason: string | null },
) {
  return db.classEnrollment.updateMany({
    where: { organizationId, status: "ACTIVE", ...where },
    data: {
      status: "ENDED",
      activeFlag: null,
      endDate: data.endDate,
      endedAt: new Date(),
      endReason: data.reason,
    },
  });
}
