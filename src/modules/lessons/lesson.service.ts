import "server-only";

import type { LessonStatus, Prisma } from "@/generated/prisma/client";
import { lockResources } from "@/lib/database/locks";
import { prisma } from "@/lib/database/prisma";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { daysBetween, localDaysRange, zonedTimeToUtc } from "@/lib/local-time";
import { isUuid, parseInput } from "@/lib/validation";
import { requireBookableLocation, requireBookableService } from "@/modules/catalog/catalog.service";
import {
  requireTeacher,
  type OrganizationContext,
} from "@/modules/organizations/organization.service";
import { requireStudents } from "@/modules/students/student.service";

import {
  createLessonInTransaction,
  findScheduleConflicts,
  scheduleLockKeys,
  ScheduleConflictError,
  toLessonDetail,
  toLessonSummary,
  TRANSACTION_OPTIONS,
  type LessonDetail,
  type LessonSummary,
} from "./lesson-scheduling";
import {
  cancelFutureBookings as cancelFutureBookingRows,
  countBooked,
  countLessonsWhere,
  deleteFutureGeneratedLessons as deleteFutureGeneratedLessonRows,
  findClassOccurrenceKeys,
  findFutureClassLessons,
  findLesson,
  findLessonSummaries,
  findParticipant,
  findStudentParticipations,
  insertParticipants,
  lockLesson,
  updateLessonRow,
  updateParticipantRow,
} from "./lesson.repository";
import {
  cancelLessonSchema,
  createLessonSchema,
  lessonRangeSchema,
  makeupLessonSchema,
  MAX_RANGE_DAYS,
  updateLessonSchema,
} from "./lesson.schemas";

export {
  createLessonInTransaction,
  findScheduleConflicts,
  ScheduleConflictError,
  TRANSACTION_OPTIONS,
  type LessonDetail,
  type LessonSummary,
  type NewLesson,
  type ScheduleConflict,
} from "./lesson-scheduling";

const MINUTE = 60_000;

function orgId(context: OrganizationContext) {
  return context.organization.id;
}

function timing(
  context: OrganizationContext,
  date: string,
  startMinute: number,
  durationMinutes: number,
) {
  const startsAt = zonedTimeToUtc(date, startMinute, context.organization.timezone);
  return { startsAt, endsAt: new Date(startsAt.getTime() + durationMinutes * MINUTE) };
}

async function requireLessonForUpdate(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  lessonId: string,
) {
  if (!isUuid(lessonId) || !(await lockLesson(tx, orgId(context), lessonId))) {
    throw new NotFoundError("Aula não encontrada.");
  }
  const lesson = await findLesson(orgId(context), lessonId, tx);
  if (!lesson) throw new NotFoundError("Aula não encontrada.");
  return lesson;
}

function requireScheduled(status: LessonStatus, action: string) {
  if (status !== "SCHEDULED") {
    throw new ConflictError(
      "LESSON_NOT_SCHEDULED",
      status === "CANCELED"
        ? `Esta aula foi cancelada: não é possível ${action}.`
        : `Esta aula já foi realizada: não é possível ${action}.`,
    );
  }
}

// Queries ---------------------------------------------------------------------

export async function getLesson(context: OrganizationContext, id: string): Promise<LessonDetail> {
  const row = isUuid(id) ? await findLesson(orgId(context), id) : null;
  if (!row) throw new NotFoundError("Aula não encontrada.");
  return toLessonDetail(row);
}

/** Agenda query: lessons whose local start date is within [from, to]. */
export async function listLessons(
  context: OrganizationContext,
  input: unknown,
): Promise<LessonSummary[]> {
  const filter = parseInput(lessonRangeSchema, input, "Período ou filtros inválidos.");
  if (daysBetween(filter.from, filter.to) > MAX_RANGE_DAYS) {
    throw new ValidationError("Período muito longo.", {
      to: [`Consulte no máximo ${MAX_RANGE_DAYS} dias por vez.`],
    });
  }
  const { start, end } = localDaysRange(filter.from, filter.to, context.organization.timezone);
  const rows = await findLessonSummaries(orgId(context), { ...filter, start, end });
  return rows.map(toLessonSummary);
}

/** Next scheduled lessons from now (dashboard, student and class pages). */
export async function listUpcomingLessons(
  context: OrganizationContext,
  options: { limit?: number; days?: number; classId?: string; studentId?: string } = {},
): Promise<LessonSummary[]> {
  const start = new Date();
  const end = new Date(start.getTime() + (options.days ?? 30) * 24 * 60 * MINUTE);
  const rows = await findLessonSummaries(
    orgId(context),
    {
      start,
      end,
      status: "SCHEDULED",
      classId: options.classId,
      studentId: options.studentId,
    },
    { take: options.limit ?? 10 },
  );
  return rows.map(toLessonSummary);
}

/** Past lessons of a class, most recent first. */
export async function listPastClassLessons(
  context: OrganizationContext,
  classId: string,
  limit = 20,
): Promise<LessonSummary[]> {
  if (!isUuid(classId)) return [];
  const rows = await findLessonSummaries(
    orgId(context),
    { start: new Date(0), end: new Date(), classId },
    { take: limit, order: "desc" },
  );
  return rows.map(toLessonSummary);
}

export function countLessons(
  context: OrganizationContext,
  filter: { start: Date; end: Date; status?: LessonStatus },
) {
  return countLessonsWhere(orgId(context), filter);
}

/**
 * A student's lessons (most recent first) with participation and attendance;
 * `before` restricts it to lessons that started before that instant (history).
 */
export async function listStudentLessons(
  context: OrganizationContext,
  studentId: string,
  options: { limit?: number; before?: Date } = {},
) {
  if (!isUuid(studentId)) return [];
  const rows = await findStudentParticipations(orgId(context), studentId, {
    take: options.limit ?? 50,
    before: options.before,
  });
  return rows.map((row) => ({
    participationStatus: row.status,
    attendance: row.attendance,
    lesson: toLessonSummary(row.lesson),
  }));
}

/**
 * Upcoming group lessons with free spots (optionally of one modality or
 * service). Source of truth for offering spots to students.
 */
export async function findOpenSpots(
  context: OrganizationContext,
  options: { days?: number; modalityId?: string; serviceId?: string; limit?: number } = {},
): Promise<LessonSummary[]> {
  const lessons = await listUpcomingLessons(context, { days: options.days ?? 14, limit: 200 });
  return lessons
    .filter(
      (lesson) =>
        lesson.format === "GROUP" &&
        lesson.spotsLeft > 0 &&
        (!options.modalityId || lesson.modalityId === options.modalityId) &&
        (!options.serviceId || lesson.serviceId === options.serviceId),
    )
    .slice(0, options.limit ?? 50);
}

// Commands --------------------------------------------------------------------

/** Standalone lesson: individual (exactly one student) or group (0..capacity students). */
export async function createLesson(context: OrganizationContext, input: unknown) {
  const data = parseInput(createLessonSchema, input, "Revise os dados da aula.");

  const id = await prisma.$transaction(async (tx) => {
    await requireTeacher(context, data.teacherMembershipId, tx);
    const service = await requireBookableService(context, data.serviceId, { db: tx });
    const location = await requireBookableLocation(context, data.locationId, { db: tx });
    const students = await requireStudents(context, data.studentIds, { db: tx, activeOnly: true });

    if (service.format === "INDIVIDUAL" && students.length !== 1) {
      throw new ValidationError("Aula individual precisa de um aluno.", {
        studentIds: ["Selecione o aluno da aula individual."],
      });
    }
    const capacity = service.format === "INDIVIDUAL" ? 1 : (data.capacity ?? service.capacity);
    const { startsAt, endsAt } = timing(
      context,
      data.date,
      data.startTime,
      data.durationMinutes ?? service.durationMinutes,
    );

    return createLessonInTransaction(tx, context, {
      service,
      location,
      teacherMembershipId: data.teacherMembershipId,
      startsAt,
      endsAt,
      capacity,
      title: data.title,
      notes: data.notes,
      participants: students.map((student) => ({ studentId: student.id })),
    });
  }, TRANSACTION_OPTIONS);

  return getLesson(context, id);
}

/**
 * Edits or reschedules a scheduled lesson. Changing time, place, teacher or
 * capacity of a class occurrence detaches it from the class schedule
 * (`manuallyModified`), so later schedule changes keep it untouched.
 */
export async function updateLesson(context: OrganizationContext, lessonId: string, input: unknown) {
  const data = parseInput(updateLessonSchema, input, "Revise os dados da aula.");
  const before = await getLesson(context, lessonId);

  await prisma.$transaction(async (tx) => {
    await requireTeacher(context, data.teacherMembershipId, tx);
    const location = await requireBookableLocation(context, data.locationId, {
      db: tx,
      allowInactiveId: before.locationId,
    });
    const bookedIds = before.participants
      .filter((participant) => participant.status === "BOOKED")
      .map((participant) => participant.studentId);

    const lockKeys = scheduleLockKeys({
      teacherMembershipId: data.teacherMembershipId,
      location,
      studentIds: bookedIds,
    });
    await lockResources(tx, lockKeys);
    const lesson = await requireLessonForUpdate(tx, context, lessonId);
    requireScheduled(lesson.status, "editar");

    const studentIds = lesson.participants
      .filter((participant) => participant.status === "BOOKED")
      .map((participant) => participant.studentId);
    await lockResources(
      tx,
      studentIds.filter((id) => !bookedIds.includes(id)).map((id) => `student:${id}`),
    );

    const duration =
      data.durationMinutes ?? (lesson.endsAt.getTime() - lesson.startsAt.getTime()) / MINUTE;
    const { startsAt, endsAt } = timing(context, data.date, data.startTime, duration);
    const capacity = lesson.format === "INDIVIDUAL" ? 1 : (data.capacity ?? lesson.capacity);
    if (capacity < studentIds.length) {
      throw new ConflictError(
        "CAPACITY_BELOW_BOOKED",
        `A aula já tem ${studentIds.length} alunos: a capacidade não pode ser menor.`,
      );
    }

    const conflicts = await findScheduleConflicts(tx, context, {
      startsAt,
      endsAt,
      teacherMembershipId: data.teacherMembershipId,
      location,
      studentIds,
      excludeLessonIds: [lesson.id],
    });
    if (conflicts.length > 0) throw new ScheduleConflictError(conflicts);

    const scheduleChanged =
      startsAt.getTime() !== lesson.startsAt.getTime() ||
      endsAt.getTime() !== lesson.endsAt.getTime() ||
      location.id !== lesson.locationId ||
      data.teacherMembershipId !== lesson.teacherMembershipId ||
      capacity !== lesson.capacity;

    await updateLessonRow(tx, orgId(context), lesson.id, {
      startsAt,
      endsAt,
      locationId: location.id,
      teacherMembershipId: data.teacherMembershipId,
      capacity,
      title: data.title,
      notes: data.notes,
      ...(scheduleChanged && lesson.classId ? { manuallyModified: true } : {}),
    });
  }, TRANSACTION_OPTIONS);

  return getLesson(context, lessonId);
}

/** Cancels the lesson; bookings and history are kept. */
export async function cancelLesson(
  context: OrganizationContext,
  lessonId: string,
  input: unknown = {},
) {
  const { reason } = parseInput(cancelLessonSchema, input);
  await prisma.$transaction(async (tx) => {
    const lesson = await requireLessonForUpdate(tx, context, lessonId);
    requireScheduled(lesson.status, "cancelar");
    await updateLessonRow(tx, orgId(context), lesson.id, {
      status: "CANCELED",
      canceledAt: new Date(),
      cancelReason: reason,
      ...(lesson.classId ? { manuallyModified: true } : {}),
    });
  }, TRANSACTION_OPTIONS);
  return getLesson(context, lessonId);
}

/** Marks a lesson that already started as completed ("realizada"). */
export async function completeLesson(context: OrganizationContext, lessonId: string) {
  await prisma.$transaction(async (tx) => {
    const lesson = await requireLessonForUpdate(tx, context, lessonId);
    requireScheduled(lesson.status, "marcar como realizada");
    if (lesson.startsAt.getTime() > Date.now()) {
      throw new ConflictError("LESSON_NOT_STARTED", "A aula ainda não começou.");
    }
    await updateLessonRow(tx, orgId(context), lesson.id, {
      status: "COMPLETED",
      completedAt: new Date(),
    });
  }, TRANSACTION_OPTIONS);
  return getLesson(context, lessonId);
}

/**
 * Reposição: a new lesson for a canceled one, with the same service, teacher,
 * capacity and the students that were booked (inactive students are skipped).
 */
export async function scheduleMakeupLesson(
  context: OrganizationContext,
  canceledLessonId: string,
  input: unknown,
) {
  const data = parseInput(makeupLessonSchema, input, "Revise os dados da reposição.");
  const original = await getLesson(context, canceledLessonId);
  if (original.status !== "CANCELED") {
    throw new ConflictError("LESSON_NOT_CANCELED", "Só aulas canceladas podem ter reposição.");
  }

  const id = await prisma.$transaction(async (tx) => {
    const service = await requireBookableService(context, original.serviceId, {
      db: tx,
      allowInactiveId: original.serviceId,
    });
    const location = await requireBookableLocation(
      context,
      data.locationId ?? original.locationId,
      {
        db: tx,
        allowInactiveId: original.locationId,
      },
    );
    const participants = original.participants.filter(
      (participant) => participant.status === "BOOKED" && participant.studentStatus === "ACTIVE",
    );
    const duration =
      data.durationMinutes ?? (original.endsAt.getTime() - original.startsAt.getTime()) / MINUTE;
    const { startsAt, endsAt } = timing(context, data.date, data.startTime, duration);

    return createLessonInTransaction(tx, context, {
      service,
      location,
      teacherMembershipId: original.teacherMembershipId,
      startsAt,
      endsAt,
      capacity: original.capacity,
      title: original.customTitle,
      notes: data.notes,
      classId: original.classId,
      makeupForLessonId: original.id,
      participants: participants.map((participant) => ({
        studentId: participant.studentId,
        enrollmentId: participant.enrollmentId,
      })),
    });
  }, TRANSACTION_OPTIONS);

  return getLesson(context, id);
}

/** Books a student into a scheduled lesson (group spot), respecting capacity and conflicts. */
export async function addLessonParticipant(
  context: OrganizationContext,
  lessonId: string,
  studentId: string,
) {
  await prisma.$transaction(async (tx) => {
    const [student] = await requireStudents(context, [studentId], { db: tx, activeOnly: true });
    await lockResources(tx, [`student:${student.id}`]);
    const lesson = await requireLessonForUpdate(tx, context, lessonId);
    requireScheduled(lesson.status, "adicionar alunos");
    await bookStudent(tx, context, lesson, student);
    await markManuallyModified(tx, context, lesson);
  }, TRANSACTION_OPTIONS);
  return getLesson(context, lessonId);
}

/** Manual changes to a class occurrence keep it out of schedule re-syncs. */
async function markManuallyModified(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  lesson: { id: string; classId: string | null; manuallyModified: boolean },
) {
  if (lesson.classId && !lesson.manuallyModified) {
    await updateLessonRow(tx, orgId(context), lesson.id, { manuallyModified: true });
  }
}

async function bookStudent(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  lesson: {
    id: string;
    capacity: number;
    startsAt: Date;
    endsAt: Date;
    teacherMembershipId: string;
    locationId: string;
  },
  student: { id: string; name: string },
  options: { enrollmentId?: string | null; excludeLessonIds?: string[] } = {},
) {
  const existing = await findParticipant(tx, lesson.id, student.id);
  if (existing?.status === "BOOKED") {
    throw new ConflictError("ALREADY_BOOKED", `${student.name} já está nesta aula.`);
  }
  if ((await countBooked(tx, lesson.id)) >= lesson.capacity) {
    throw new ConflictError("LESSON_FULL", "Aula lotada: não há vagas disponíveis.");
  }
  const conflicts = await findScheduleConflicts(tx, context, {
    startsAt: lesson.startsAt,
    endsAt: lesson.endsAt,
    teacherMembershipId: lesson.teacherMembershipId,
    location: { id: lesson.locationId, allowsConcurrentLessons: true },
    studentIds: [student.id],
    excludeLessonIds: [lesson.id, ...(options.excludeLessonIds ?? [])],
  });
  const studentConflicts = conflicts.filter((conflict) => conflict.type === "STUDENT");
  if (studentConflicts.length > 0) throw new ScheduleConflictError(studentConflicts);

  if (existing) {
    await updateParticipantRow(tx, existing.id, {
      status: "BOOKED",
      canceledAt: null,
      attendance: null,
      attendanceRecordedAt: null,
      enrollmentId: options.enrollmentId ?? existing.enrollmentId,
    });
  } else {
    await insertParticipants(tx, [
      {
        organizationId: orgId(context),
        lessonId: lesson.id,
        studentId: student.id,
        enrollmentId: options.enrollmentId ?? null,
      },
    ]);
  }
}

/** Removes a student from a scheduled lesson (the booking row is kept as canceled). */
export async function removeLessonParticipant(
  context: OrganizationContext,
  lessonId: string,
  studentId: string,
) {
  await prisma.$transaction(async (tx) => {
    const lesson = await requireLessonForUpdate(tx, context, lessonId);
    requireScheduled(lesson.status, "remover alunos");
    const participant = isUuid(studentId) ? await findParticipant(tx, lesson.id, studentId) : null;
    if (!participant || participant.status !== "BOOKED") {
      throw new NotFoundError("Este aluno não participa desta aula.");
    }
    if (participant.attendance !== null) {
      throw new ConflictError(
        "ATTENDANCE_RECORDED",
        "A presença deste aluno já foi registrada: ele não pode ser removido.",
      );
    }
    await updateParticipantRow(tx, participant.id, { status: "CANCELED", canceledAt: new Date() });
    await markManuallyModified(tx, context, lesson);
  }, TRANSACTION_OPTIONS);
  return getLesson(context, lessonId);
}

/**
 * Remarca um aluno: moves his booking from one scheduled lesson to another
 * (e.g. a makeup in a different group) in a single transaction.
 */
export async function moveLessonParticipant(
  context: OrganizationContext,
  input: { fromLessonId: string; toLessonId: string; studentId: string },
) {
  if (input.fromLessonId === input.toLessonId) {
    throw new ValidationError("Escolha outra aula.", { toLessonId: ["Escolha outra aula."] });
  }
  await prisma.$transaction(async (tx) => {
    const [student] = await requireStudents(context, [input.studentId], {
      db: tx,
      activeOnly: true,
    });
    await lockResources(tx, [`student:${student.id}`]);
    const [firstId, secondId] = [input.fromLessonId, input.toLessonId].sort();
    await requireLessonForUpdate(tx, context, firstId);
    await requireLessonForUpdate(tx, context, secondId);
    const from = await findLesson(orgId(context), input.fromLessonId, tx);
    const to = await findLesson(orgId(context), input.toLessonId, tx);
    if (!from || !to) throw new NotFoundError("Aula não encontrada.");
    requireScheduled(from.status, "remarcar alunos");
    requireScheduled(to.status, "receber alunos");

    const participant = await findParticipant(tx, from.id, student.id);
    if (!participant || participant.status !== "BOOKED") {
      throw new NotFoundError("Este aluno não participa da aula de origem.");
    }
    if (participant.attendance !== null) {
      throw new ConflictError(
        "ATTENDANCE_RECORDED",
        "A presença deste aluno já foi registrada na aula de origem.",
      );
    }
    await bookStudent(tx, context, to, student, { excludeLessonIds: [from.id] });
    await updateParticipantRow(tx, participant.id, { status: "CANCELED", canceledAt: new Date() });
    await markManuallyModified(tx, context, from);
    await markManuallyModified(tx, context, to);
  }, TRANSACTION_OPTIONS);
  return getLesson(context, input.toLessonId);
}

/**
 * Cancels one student's booking: an individual lesson is canceled as a
 * whole; in a group lesson only the student's spot is released.
 */
export async function cancelStudentBooking(
  context: OrganizationContext,
  input: { lessonId: string; studentId: string; reason?: string | null },
) {
  const lesson = await getLesson(context, input.lessonId);
  const booked = lesson.participants.some(
    (participant) => participant.studentId === input.studentId && participant.status === "BOOKED",
  );
  if (!booked) throw new NotFoundError("Este aluno não participa desta aula.");
  if (lesson.format === "INDIVIDUAL") {
    return cancelLesson(context, lesson.id, { reason: input.reason ?? null });
  }
  return removeLessonParticipant(context, lesson.id, input.studentId);
}

// Class integration (used by the classes module) --------------------------------

export function getClassOccurrenceKeys(
  tx: Prisma.TransactionClient,
  classId: string,
  window: { start: Date; end: Date },
) {
  return findClassOccurrenceKeys(tx, classId, window);
}

export function deleteFutureGeneratedLessons(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  classId: string,
  after: Date,
) {
  return deleteFutureGeneratedLessonRows(tx, orgId(context), classId, after);
}

export function cancelFutureBookings(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  filter: { studentId: string; enrollmentId?: string },
) {
  return cancelFutureBookingRows(tx, orgId(context), { ...filter, after: new Date() });
}

/**
 * Books a newly enrolled student into the class's future scheduled lessons.
 * Lessons that are full or overlap another lesson of the student are skipped
 * and reported instead of failing the whole enrollment.
 */
export async function bookEnrollmentIntoFutureLessons(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  input: { classId: string; enrollmentId: string; student: { id: string; name: string } },
) {
  await lockResources(tx, [`student:${input.student.id}`]);
  const lessons = await findFutureClassLessons(tx, orgId(context), input.classId, new Date());
  const skipped: { lessonId: string; startsAt: Date; reason: string }[] = [];
  let booked = 0;

  for (const lesson of lessons) {
    await lockLesson(tx, orgId(context), lesson.id);
    const full = await findLesson(orgId(context), lesson.id, tx);
    if (!full) continue;
    try {
      await bookStudent(tx, context, full, input.student, { enrollmentId: input.enrollmentId });
      booked += 1;
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      if (error.code === "ALREADY_BOOKED") continue;
      skipped.push({ lessonId: lesson.id, startsAt: lesson.startsAt, reason: error.message });
    }
  }
  return { booked, skipped };
}
