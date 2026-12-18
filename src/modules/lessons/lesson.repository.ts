import "server-only";

import type { LessonStatus, Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "@/lib/database/prisma";

const lessonSummarySelect = {
  id: true,
  title: true,
  startsAt: true,
  endsAt: true,
  status: true,
  format: true,
  capacity: true,
  classId: true,
  occurrenceStartsAt: true,
  manuallyModified: true,
  notes: true,
  cancelReason: true,
  canceledAt: true,
  completedAt: true,
  makeupForLessonId: true,
  serviceId: true,
  modalityId: true,
  locationId: true,
  teacherMembershipId: true,
  class: { select: { id: true, name: true } },
  service: { select: { id: true, name: true } },
  modality: { select: { id: true, name: true } },
  location: { select: { id: true, name: true, allowsConcurrentLessons: true } },
  teacher: { select: { id: true, user: { select: { name: true } } } },
  _count: { select: { participants: { where: { status: "BOOKED" } } } },
} satisfies Prisma.LessonSelect;

const participantSelect = {
  id: true,
  studentId: true,
  enrollmentId: true,
  status: true,
  attendance: true,
  attendanceRecordedAt: true,
  canceledAt: true,
  createdAt: true,
  student: { select: { id: true, name: true, phone: true, status: true } },
} satisfies Prisma.LessonParticipantSelect;

const lessonDetailSelect = {
  ...lessonSummarySelect,
  participants: {
    select: participantSelect,
    orderBy: [{ status: "asc" }, { student: { name: "asc" } }],
  },
  makeupFor: { select: { id: true, startsAt: true, title: true } },
  makeups: {
    select: { id: true, startsAt: true, status: true },
    orderBy: { startsAt: "asc" },
  },
} satisfies Prisma.LessonSelect;

export type LessonSummaryRow = Prisma.LessonGetPayload<{ select: typeof lessonSummarySelect }>;
export type LessonDetailRow = Prisma.LessonGetPayload<{ select: typeof lessonDetailSelect }>;
export type ParticipantRow = Prisma.LessonParticipantGetPayload<{
  select: typeof participantSelect;
}>;

export type LessonFilter = {
  start: Date;
  end: Date;
  modalityId?: string | null;
  locationId?: string | null;
  teacherMembershipId?: string | null;
  classId?: string | null;
  status?: LessonStatus | null;
  studentId?: string | null;
};

function lessonWhere(organizationId: string, filter: LessonFilter): Prisma.LessonWhereInput {
  return {
    organizationId,
    startsAt: { gte: filter.start, lt: filter.end },
    ...(filter.modalityId ? { modalityId: filter.modalityId } : {}),
    ...(filter.locationId ? { locationId: filter.locationId } : {}),
    ...(filter.teacherMembershipId ? { teacherMembershipId: filter.teacherMembershipId } : {}),
    ...(filter.classId ? { classId: filter.classId } : {}),
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.studentId
      ? { participants: { some: { studentId: filter.studentId, status: "BOOKED" } } }
      : {}),
  };
}

export function findLessonSummaries(
  organizationId: string,
  filter: LessonFilter,
  options: { take?: number; order?: "asc" | "desc" } = {},
) {
  return prisma.lesson.findMany({
    where: lessonWhere(organizationId, filter),
    orderBy: [{ startsAt: options.order ?? "asc" }, { id: "asc" }],
    take: options.take,
    select: lessonSummarySelect,
  });
}

export function countLessonsWhere(organizationId: string, filter: LessonFilter) {
  return prisma.lesson.count({ where: lessonWhere(organizationId, filter) });
}

export function findLesson(organizationId: string, id: string, db: Db = prisma) {
  return db.lesson.findFirst({ where: { id, organizationId }, select: lessonDetailSelect });
}

/** Row lock that serializes capacity and attendance changes of one lesson. */
export async function lockLesson(tx: Prisma.TransactionClient, organizationId: string, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM lessons
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
    FOR UPDATE
  `;
  return rows.length > 0;
}

export function findOverlappingLessons(
  db: Db,
  organizationId: string,
  window: {
    start: Date;
    end: Date;
    teacherMembershipId: string;
    locationId: string | null;
    excludeIds: string[];
  },
) {
  return db.lesson.findMany({
    where: {
      organizationId,
      status: { not: "CANCELED" },
      startsAt: { lt: window.end },
      endsAt: { gt: window.start },
      id: { notIn: window.excludeIds },
      OR: [
        { teacherMembershipId: window.teacherMembershipId },
        ...(window.locationId ? [{ locationId: window.locationId }] : []),
      ],
    },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      startsAt: true,
      teacherMembershipId: true,
      locationId: true,
      title: true,
      class: { select: { name: true } },
      service: { select: { name: true } },
    },
  });
}

export function findStudentOverlaps(
  db: Db,
  organizationId: string,
  window: { start: Date; end: Date; studentIds: string[]; excludeIds: string[] },
) {
  return db.lessonParticipant.findMany({
    where: {
      organizationId,
      status: "BOOKED",
      studentId: { in: window.studentIds },
      lesson: {
        status: { not: "CANCELED" },
        startsAt: { lt: window.end },
        endsAt: { gt: window.start },
        id: { notIn: window.excludeIds },
      },
    },
    select: {
      studentId: true,
      student: { select: { name: true } },
      lesson: { select: { startsAt: true } },
    },
  });
}

/** Busy intervals of a teacher and/or location (for free-slot search). */
export function findBusyIntervals(
  organizationId: string,
  window: { start: Date; end: Date; teacherMembershipId: string; locationId: string | null },
) {
  return prisma.lesson.findMany({
    where: {
      organizationId,
      status: { not: "CANCELED" },
      startsAt: { lt: window.end },
      endsAt: { gt: window.start },
      OR: [
        { teacherMembershipId: window.teacherMembershipId },
        ...(window.locationId ? [{ locationId: window.locationId }] : []),
      ],
    },
    select: { startsAt: true, endsAt: true },
  });
}

export function insertLesson(db: Db, data: Prisma.LessonUncheckedCreateInput) {
  return db.lesson.create({ data, select: { id: true } });
}

export function insertParticipants(db: Db, rows: Prisma.LessonParticipantCreateManyInput[]) {
  return db.lessonParticipant.createMany({ data: rows });
}

export function updateLessonRow(
  db: Db,
  organizationId: string,
  id: string,
  data: Prisma.LessonUncheckedUpdateManyInput,
) {
  return db.lesson.updateMany({ where: { id, organizationId }, data });
}

export function findParticipant(db: Db, lessonId: string, studentId: string) {
  return db.lessonParticipant.findUnique({
    where: { lessonId_studentId: { lessonId, studentId } },
    select: participantSelect,
  });
}

export function updateParticipantRow(
  db: Db,
  id: string,
  data: Prisma.LessonParticipantUncheckedUpdateInput,
) {
  return db.lessonParticipant.update({ where: { id }, data, select: { id: true } });
}

export function countBooked(db: Db, lessonId: string) {
  return db.lessonParticipant.count({ where: { lessonId, status: "BOOKED" } });
}

export function findStudentParticipations(
  organizationId: string,
  studentId: string,
  options: { take: number; before?: Date },
) {
  return prisma.lessonParticipant.findMany({
    where: {
      organizationId,
      studentId,
      ...(options.before ? { lesson: { startsAt: { lt: options.before } } } : {}),
    },
    orderBy: [{ lesson: { startsAt: "desc" } }, { id: "asc" }],
    take: options.take,
    select: {
      id: true,
      status: true,
      attendance: true,
      lesson: { select: lessonSummarySelect },
    },
  });
}

/** Booked participations of lessons that already started and were not canceled. */
export function findAttendanceRows(
  organizationId: string,
  filter: { studentId?: string; classId?: string; start?: Date; end: Date },
) {
  return prisma.lessonParticipant.findMany({
    where: {
      organizationId,
      status: "BOOKED",
      ...(filter.studentId ? { studentId: filter.studentId } : {}),
      lesson: {
        status: { not: "CANCELED" },
        startsAt: { ...(filter.start ? { gte: filter.start } : {}), lt: filter.end },
        ...(filter.classId ? { classId: filter.classId } : {}),
      },
    },
    select: { studentId: true, attendance: true, student: { select: { name: true } } },
  });
}

// Used by the classes module through the lessons service ----------------------

export async function findClassOccurrenceKeys(
  db: Db,
  classId: string,
  window: { start: Date; end: Date },
) {
  const rows = await db.lesson.findMany({
    where: { classId, occurrenceStartsAt: { gte: window.start, lt: window.end } },
    select: { occurrenceStartsAt: true },
  });
  return new Set(rows.map((row) => row.occurrenceStartsAt?.getTime()));
}

/**
 * Future occurrences that still follow the class schedule: scheduled, never
 * edited on their own and without recorded attendance.
 */
export function deleteFutureGeneratedLessons(
  db: Db,
  organizationId: string,
  classId: string,
  after: Date,
) {
  return db.lesson.deleteMany({
    where: {
      organizationId,
      classId,
      status: "SCHEDULED",
      manuallyModified: false,
      occurrenceStartsAt: { not: null },
      startsAt: { gt: after },
      participants: { none: { attendance: { not: null } } },
      makeups: { none: {} },
    },
  });
}

export function findFutureClassLessons(
  db: Db,
  organizationId: string,
  classId: string,
  after: Date,
) {
  return db.lesson.findMany({
    where: { organizationId, classId, status: "SCHEDULED", startsAt: { gt: after } },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      capacity: true,
      _count: { select: { participants: { where: { status: "BOOKED" } } } },
    },
  });
}

/** Releases future, not-yet-attended bookings (enrollment ended or student deactivated). */
export function cancelFutureBookings(
  db: Db,
  organizationId: string,
  filter: { studentId: string; enrollmentId?: string; after: Date },
) {
  return db.lessonParticipant.updateMany({
    where: {
      organizationId,
      studentId: filter.studentId,
      ...(filter.enrollmentId ? { enrollmentId: filter.enrollmentId } : {}),
      status: "BOOKED",
      attendance: null,
      lesson: { status: "SCHEDULED", startsAt: { gt: filter.after } },
    },
    data: { status: "CANCELED", canceledAt: new Date() },
  });
}
