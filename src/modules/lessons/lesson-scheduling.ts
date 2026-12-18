import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { formatDateTime } from "@/lib/dates";
import { lockResources } from "@/lib/database/locks";
import type { Db } from "@/lib/database/prisma";
import { ConflictError } from "@/lib/errors";
import type { BookableLocation, BookableService } from "@/modules/catalog/catalog.service";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import {
  findOverlappingLessons,
  findStudentOverlaps,
  insertLesson,
  insertParticipants,
  type LessonDetailRow,
  type LessonSummaryRow,
} from "./lesson.repository";

export const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 30_000 } as const;

export type ScheduleConflict = {
  type: "TEACHER" | "LOCATION" | "STUDENT";
  message: string;
  startsAt: Date;
  lessonId?: string;
  studentId?: string;
};

/** Raised when the requested time overlaps the teacher, location or a student. */
export class ScheduleConflictError extends ConflictError {
  constructor(readonly conflicts: ScheduleConflict[]) {
    super(`${conflicts[0].type}_CONFLICT`, conflicts.map((conflict) => conflict.message).join(" "));
  }
}

export type ScheduleWindow = {
  startsAt: Date;
  endsAt: Date;
  teacherMembershipId: string;
  location: Pick<BookableLocation, "id" | "allowsConcurrentLessons">;
  studentIds: string[];
  /** Lessons ignored by the overlap check (the lesson being edited or left). */
  excludeLessonIds?: string[];
};

export function scheduleLockKeys(window: Omit<ScheduleWindow, "startsAt" | "endsAt">) {
  return [
    `teacher:${window.teacherMembershipId}`,
    ...(window.location.allowsConcurrentLessons ? [] : [`location:${window.location.id}`]),
    ...window.studentIds.map((id) => `student:${id}`),
  ];
}

function lessonLabel(row: {
  title: string | null;
  class: { name: string } | null;
  service: { name: string };
}) {
  return row.title ?? row.class?.name ?? row.service.name;
}

/**
 * Overlaps for the window. Only reliable as a guarantee when the caller holds
 * the advisory locks of `scheduleLockKeys` inside the same transaction.
 */
export async function findScheduleConflicts(
  db: Db,
  context: OrganizationContext,
  window: ScheduleWindow,
): Promise<ScheduleConflict[]> {
  const timeZone = context.organization.timezone;
  const excludeIds = window.excludeLessonIds ?? [];
  const conflicts: ScheduleConflict[] = [];

  const lessons = await findOverlappingLessons(db, context.organization.id, {
    start: window.startsAt,
    end: window.endsAt,
    teacherMembershipId: window.teacherMembershipId,
    locationId: window.location.allowsConcurrentLessons ? null : window.location.id,
    excludeIds,
  });
  for (const lesson of lessons) {
    const when = formatDateTime(lesson.startsAt, timeZone);
    if (lesson.teacherMembershipId === window.teacherMembershipId) {
      conflicts.push({
        type: "TEACHER",
        lessonId: lesson.id,
        startsAt: lesson.startsAt,
        message: `O professor já tem "${lessonLabel(lesson)}" em ${when}.`,
      });
    } else {
      conflicts.push({
        type: "LOCATION",
        lessonId: lesson.id,
        startsAt: lesson.startsAt,
        message: `O local já está ocupado por "${lessonLabel(lesson)}" em ${when}.`,
      });
    }
  }

  if (window.studentIds.length > 0) {
    const overlaps = await findStudentOverlaps(db, context.organization.id, {
      start: window.startsAt,
      end: window.endsAt,
      studentIds: window.studentIds,
      excludeIds,
    });
    for (const overlap of overlaps) {
      conflicts.push({
        type: "STUDENT",
        studentId: overlap.studentId,
        startsAt: overlap.lesson.startsAt,
        message: `${overlap.student.name} já tem aula em ${formatDateTime(overlap.lesson.startsAt, timeZone)}.`,
      });
    }
  }
  return conflicts;
}

export type NewLesson = {
  service: BookableService;
  location: BookableLocation;
  teacherMembershipId: string;
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  title: string | null;
  notes: string | null;
  classId?: string | null;
  occurrenceStartsAt?: Date | null;
  makeupForLessonId?: string | null;
  participants: { studentId: string; enrollmentId?: string | null }[];
};

/**
 * Creates a lesson and its bookings atomically: takes the advisory locks,
 * re-checks conflicts under the locks and only then inserts. Throws
 * ScheduleConflictError or ConflictError("LESSON_FULL") without writing.
 */
export async function createLessonInTransaction(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  lesson: NewLesson,
): Promise<string> {
  const capacity = lesson.service.format === "INDIVIDUAL" ? 1 : lesson.capacity;
  if (lesson.participants.length > capacity) {
    throw new ConflictError(
      "LESSON_FULL",
      `A aula comporta ${capacity} aluno(s) e foram selecionados ${lesson.participants.length}.`,
    );
  }

  const window: ScheduleWindow = {
    startsAt: lesson.startsAt,
    endsAt: lesson.endsAt,
    teacherMembershipId: lesson.teacherMembershipId,
    location: lesson.location,
    studentIds: lesson.participants.map((participant) => participant.studentId),
  };
  await lockResources(tx, scheduleLockKeys(window));
  const conflicts = await findScheduleConflicts(tx, context, window);
  if (conflicts.length > 0) throw new ScheduleConflictError(conflicts);

  const { id } = await insertLesson(tx, {
    organizationId: context.organization.id,
    classId: lesson.classId ?? null,
    occurrenceStartsAt: lesson.occurrenceStartsAt ?? null,
    makeupForLessonId: lesson.makeupForLessonId ?? null,
    serviceId: lesson.service.id,
    modalityId: lesson.service.modalityId,
    locationId: lesson.location.id,
    teacherMembershipId: lesson.teacherMembershipId,
    format: lesson.service.format,
    capacity,
    title: lesson.title,
    notes: lesson.notes,
    startsAt: lesson.startsAt,
    endsAt: lesson.endsAt,
  });
  if (lesson.participants.length > 0) {
    await insertParticipants(
      tx,
      lesson.participants.map((participant) => ({
        organizationId: context.organization.id,
        lessonId: id,
        studentId: participant.studentId,
        enrollmentId: participant.enrollmentId ?? null,
      })),
    );
  }
  return id;
}

// Read models -----------------------------------------------------------------

export type LessonKind = "CLASS" | "INDIVIDUAL" | "GROUP";

export type LessonSummary = {
  id: string;
  /** Display name: custom title, class name or service name. */
  title: string;
  customTitle: string | null;
  kind: LessonKind;
  startsAt: Date;
  endsAt: Date;
  status: LessonSummaryRow["status"];
  format: LessonSummaryRow["format"];
  capacity: number;
  booked: number;
  spotsLeft: number;
  classId: string | null;
  className: string | null;
  serviceId: string;
  serviceName: string;
  modalityId: string;
  modalityName: string;
  locationId: string;
  locationName: string;
  locationAllowsConcurrentLessons: boolean;
  teacherMembershipId: string;
  teacherName: string;
  occurrenceStartsAt: Date | null;
  manuallyModified: boolean;
  isMakeup: boolean;
  notes: string | null;
  cancelReason: string | null;
  canceledAt: Date | null;
  completedAt: Date | null;
};

export type LessonParticipant = {
  id: string;
  studentId: string;
  studentName: string;
  studentPhone: string;
  studentStatus: "ACTIVE" | "INACTIVE";
  enrollmentId: string | null;
  status: "BOOKED" | "CANCELED";
  attendance: "PRESENT" | "ABSENT" | "EXCUSED" | null;
  attendanceRecordedAt: Date | null;
};

export type LessonDetail = LessonSummary & {
  participants: LessonParticipant[];
  makeupFor: { id: string; startsAt: Date } | null;
  makeups: { id: string; startsAt: Date; status: LessonSummaryRow["status"] }[];
};

export function toLessonSummary(row: LessonSummaryRow): LessonSummary {
  const booked = row._count.participants;
  return {
    id: row.id,
    title: row.title ?? row.class?.name ?? row.service.name,
    customTitle: row.title,
    kind: row.classId ? "CLASS" : row.format === "INDIVIDUAL" ? "INDIVIDUAL" : "GROUP",
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: row.status,
    format: row.format,
    capacity: row.capacity,
    booked,
    spotsLeft: Math.max(0, row.capacity - booked),
    classId: row.classId,
    className: row.class?.name ?? null,
    serviceId: row.serviceId,
    serviceName: row.service.name,
    modalityId: row.modalityId,
    modalityName: row.modality.name,
    locationId: row.locationId,
    locationName: row.location.name,
    locationAllowsConcurrentLessons: row.location.allowsConcurrentLessons,
    teacherMembershipId: row.teacherMembershipId,
    teacherName: row.teacher.user.name,
    occurrenceStartsAt: row.occurrenceStartsAt,
    manuallyModified: row.manuallyModified,
    isMakeup: row.makeupForLessonId !== null,
    notes: row.notes,
    cancelReason: row.cancelReason,
    canceledAt: row.canceledAt,
    completedAt: row.completedAt,
  };
}

export function toLessonDetail(row: LessonDetailRow): LessonDetail {
  return {
    ...toLessonSummary(row),
    participants: row.participants.map((participant) => ({
      id: participant.id,
      studentId: participant.studentId,
      studentName: participant.student.name,
      studentPhone: participant.student.phone,
      studentStatus: participant.student.status,
      enrollmentId: participant.enrollmentId,
      status: participant.status,
      attendance: participant.attendance,
      attendanceRecordedAt: participant.attendanceRecordedAt,
    })),
    makeupFor: row.makeupFor ? { id: row.makeupFor.id, startsAt: row.makeupFor.startsAt } : null,
    makeups: row.makeups,
  };
}
