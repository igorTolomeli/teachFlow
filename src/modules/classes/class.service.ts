import "server-only";

import type { ClassStatus, Prisma } from "@/generated/prisma/client";
import { formatDateTime } from "@/lib/dates";
import { lockResources } from "@/lib/database/locks";
import { prisma, type Db } from "@/lib/database/prisma";
import { getServerEnv } from "@/lib/env";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  addDays,
  formatMinuteOfDay,
  fromDateOnly,
  toDateOnly,
  toLocalDate,
  weekdayOf,
  zonedTimeToUtc,
  type LocalDate,
} from "@/lib/local-time";
import { isUuid, parseInput } from "@/lib/validation";
import { requireBookableLocation, requireBookableService } from "@/modules/catalog/catalog.service";
import {
  bookEnrollmentIntoFutureLessons,
  cancelFutureBookings,
  createLessonInTransaction,
  deleteFutureGeneratedLessons,
  findScheduleConflicts,
  getClassOccurrenceKeys,
  TRANSACTION_OPTIONS,
} from "@/modules/lessons/lesson.service";
import {
  requireTeacher,
  type OrganizationContext,
} from "@/modules/organizations/organization.service";
import { getStudent, requireStudents, setStudentStatus } from "@/modules/students/student.service";

import {
  countActiveEnrollments,
  countClasses,
  endEnrollmentRows,
  findActiveEnrollment,
  findClass,
  findClasses,
  findEnrollment,
  findEnrollments,
  insertClass,
  insertEnrollment,
  lockClass,
  replaceSchedules,
  updateClassRow,
  type ClassRow,
  type EnrollmentRow,
} from "./class.repository";
import {
  classInputSchema,
  classStatusSchema,
  endEnrollmentSchema,
  WEEKDAY_LABELS,
} from "./class.schemas";

const MINUTE = 60_000;

export type ClassSummary = {
  id: string;
  name: string;
  description: string | null;
  status: ClassStatus;
  capacity: number;
  enrolled: number;
  spotsLeft: number;
  durationMinutes: number;
  startDate: LocalDate;
  endDate: LocalDate | null;
  generatedUntil: LocalDate | null;
  serviceId: string;
  serviceName: string;
  serviceFormat: ClassRow["service"]["format"];
  modalityId: string;
  modalityName: string;
  locationId: string;
  locationName: string;
  teacherMembershipId: string;
  teacherName: string;
  schedules: { weekday: number; startMinute: number; startTime: string }[];
  /** e.g. "Seg 18:00 · Qua 18:00" */
  scheduleLabel: string;
};

export type Enrollment = {
  id: string;
  classId: string;
  className: string;
  classStatus: ClassStatus;
  studentId: string;
  studentName: string;
  studentPhone: string;
  studentStatus: "ACTIVE" | "INACTIVE";
  status: "ACTIVE" | "ENDED";
  startDate: LocalDate;
  endDate: LocalDate | null;
  endReason: string | null;
};

export type GenerationReport = {
  created: number;
  skipped: { startsAt: Date; reason: string }[];
  studentsLeftOut: { startsAt: Date; reason: string }[];
  generatedUntil: LocalDate | null;
};

function orgId(context: OrganizationContext) {
  return context.organization.id;
}

function scheduleLabel(schedules: { weekday: number; startMinute: number }[]) {
  return [...schedules]
    .sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.startMinute - b.startMinute)
    .map(
      (slot) =>
        `${WEEKDAY_LABELS[slot.weekday].slice(0, 3)} ${formatMinuteOfDay(slot.startMinute)}`,
    )
    .join(" · ");
}

function toSummary(row: ClassRow): ClassSummary {
  const enrolled = row._count.enrollments;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    status: row.status,
    capacity: row.capacity,
    enrolled,
    spotsLeft: Math.max(0, row.capacity - enrolled),
    durationMinutes: row.durationMinutes,
    startDate: fromDateOnly(row.startDate),
    endDate: row.endDate ? fromDateOnly(row.endDate) : null,
    generatedUntil: row.generatedUntil ? fromDateOnly(row.generatedUntil) : null,
    serviceId: row.serviceId,
    serviceName: row.service.name,
    serviceFormat: row.service.format,
    modalityId: row.modalityId,
    modalityName: row.modality.name,
    locationId: row.locationId,
    locationName: row.location.name,
    teacherMembershipId: row.teacherMembershipId,
    teacherName: row.teacher.user.name,
    schedules: row.schedules.map((slot) => ({
      ...slot,
      startTime: formatMinuteOfDay(slot.startMinute),
    })),
    scheduleLabel: scheduleLabel(row.schedules),
  };
}

function toEnrollment(row: EnrollmentRow): Enrollment {
  return {
    id: row.id,
    classId: row.classId,
    className: row.class.name,
    classStatus: row.class.status,
    studentId: row.studentId,
    studentName: row.student.name,
    studentPhone: row.student.phone,
    studentStatus: row.student.status,
    status: row.status,
    startDate: fromDateOnly(row.startDate),
    endDate: row.endDate ? fromDateOnly(row.endDate) : null,
    endReason: row.endReason,
  };
}

function today(context: OrganizationContext): LocalDate {
  return toLocalDate(new Date(), context.organization.timezone);
}

// Queries ---------------------------------------------------------------------

export async function listClasses(
  context: OrganizationContext,
  filter: { status?: ClassStatus } = {},
): Promise<ClassSummary[]> {
  return (await findClasses(orgId(context), filter.status)).map(toSummary);
}

export function countClassesByStatus(context: OrganizationContext, status?: ClassStatus) {
  return countClasses(orgId(context), status);
}

export async function getClass(
  context: OrganizationContext,
  id: string,
  db: Db = prisma,
): Promise<ClassSummary> {
  const row = isUuid(id) ? await findClass(orgId(context), id, db) : null;
  if (!row) throw new NotFoundError("Turma não encontrada.");
  return toSummary(row);
}

export async function listClassEnrollments(
  context: OrganizationContext,
  classId: string,
): Promise<Enrollment[]> {
  if (!isUuid(classId)) return [];
  return (await findEnrollments(prisma, orgId(context), { classId })).map(toEnrollment);
}

export async function listActiveEnrollmentKeys(context: OrganizationContext) {
  const rows = await findEnrollments(prisma, orgId(context), { status: "ACTIVE" });
  return rows.map((row) => ({
    id: row.id,
    classId: row.classId,
    studentId: row.studentId,
    className: row.class.name,
    studentPhone: row.student.phone,
  }));
}

export async function listStudentEnrollments(
  context: OrganizationContext,
  studentId: string,
): Promise<Enrollment[]> {
  if (!isUuid(studentId)) return [];
  return (await findEnrollments(prisma, orgId(context), { studentId })).map(toEnrollment);
}

// Recurrence ------------------------------------------------------------------

async function requireLockedClass(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  classId: string,
) {
  if (!isUuid(classId) || !(await lockClass(tx, orgId(context), classId))) {
    throw new NotFoundError("Turma não encontrada.");
  }
  const row = await findClass(orgId(context), classId, tx);
  if (!row) throw new NotFoundError("Turma não encontrada.");
  return row;
}

/**
 * Creates the missing occurrences of a class from today until the horizon
 * (LESSON_GENERATION_HORIZON_DAYS) or the class end date. Idempotent: an
 * occurrence whose original slot already exists — even canceled or moved —
 * is never recreated. Occurrences that collide with the teacher or location
 * are skipped and reported; enrolled students who are busy at that time are
 * left out of that occurrence only.
 */
async function generateOccurrences(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  row: ClassRow,
): Promise<GenerationReport> {
  const report: GenerationReport = {
    created: 0,
    skipped: [],
    studentsLeftOut: [],
    generatedUntil: null,
  };
  if (row.status !== "ACTIVE") return report;

  const timeZone = context.organization.timezone;
  const now = new Date();
  const horizonEnd = addDays(today(context), getServerEnv().LESSON_GENERATION_HORIZON_DAYS);
  const startDate = fromDateOnly(row.startDate);
  const from = startDate > today(context) ? startDate : today(context);
  const endDate = row.endDate ? fromDateOnly(row.endDate) : null;
  const until = endDate && endDate < horizonEnd ? endDate : horizonEnd;
  if (from > until) return { ...report, generatedUntil: until };

  const service = await requireBookableService(context, row.serviceId, {
    db: tx,
    allowInactiveId: row.serviceId,
  });
  const location = await requireBookableLocation(context, row.locationId, {
    db: tx,
    allowInactiveId: row.locationId,
  });
  const existing = await getClassOccurrenceKeys(tx, row.id, {
    start: zonedTimeToUtc(from, 0, timeZone),
    end: zonedTimeToUtc(addDays(until, 1), 0, timeZone),
  });
  const enrollments = await findEnrollments(tx, orgId(context), {
    classId: row.id,
    status: "ACTIVE",
  });
  const activeEnrollments = enrollments.filter(
    (enrollment) => enrollment.student.status === "ACTIVE",
  );

  for (let day = from; day <= until; day = addDays(day, 1)) {
    const weekday = weekdayOf(day);
    for (const slot of row.schedules.filter((candidate) => candidate.weekday === weekday)) {
      const startsAt = zonedTimeToUtc(day, slot.startMinute, timeZone);
      if (startsAt <= now || existing.has(startsAt.getTime())) continue;
      const endsAt = new Date(startsAt.getTime() + row.durationMinutes * MINUTE);

      const candidates = activeEnrollments.filter(
        (enrollment) => fromDateOnly(enrollment.startDate) <= day,
      );
      const window = {
        startsAt,
        endsAt,
        teacherMembershipId: row.teacherMembershipId,
        location,
        studentIds: candidates.map((enrollment) => enrollment.studentId),
      };
      await lockResources(tx, [
        `teacher:${window.teacherMembershipId}`,
        ...(location.allowsConcurrentLessons ? [] : [`location:${location.id}`]),
        ...window.studentIds.map((id) => `student:${id}`),
      ]);
      const conflicts = await findScheduleConflicts(tx, context, window);
      const blocking = conflicts.filter((conflict) => conflict.type !== "STUDENT");
      if (blocking.length > 0) {
        report.skipped.push({ startsAt, reason: blocking.map((item) => item.message).join(" ") });
        continue;
      }
      const busyStudents = new Set(
        conflicts.filter((conflict) => conflict.type === "STUDENT").map((item) => item.studentId),
      );
      for (const conflict of conflicts.filter((item) => item.type === "STUDENT")) {
        report.studentsLeftOut.push({ startsAt, reason: conflict.message });
      }

      await createLessonInTransaction(tx, context, {
        service,
        location,
        teacherMembershipId: row.teacherMembershipId,
        startsAt,
        endsAt,
        capacity: row.capacity,
        title: null,
        notes: null,
        classId: row.id,
        occurrenceStartsAt: startsAt,
        participants: candidates
          .filter((enrollment) => !busyStudents.has(enrollment.studentId))
          .map((enrollment) => ({ studentId: enrollment.studentId, enrollmentId: enrollment.id })),
      });
      report.created += 1;
    }
  }

  await updateClassRow(tx, orgId(context), row.id, { generatedUntil: toDateOnly(until) });
  return { ...report, generatedUntil: until };
}

/** "Gerar próximas aulas": extends the class's occurrences up to the horizon. */
export async function generateClassLessons(context: OrganizationContext, classId: string) {
  return prisma.$transaction(async (tx) => {
    const row = await requireLockedClass(tx, context, classId);
    if (row.status !== "ACTIVE") {
      throw new ConflictError("CLASS_NOT_ACTIVE", "Só turmas ativas geram aulas.");
    }
    return generateOccurrences(tx, context, row);
  }, TRANSACTION_OPTIONS);
}

// Commands --------------------------------------------------------------------

async function validateClassInput(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  input: unknown,
  current?: ClassRow,
) {
  const data = parseInput(classInputSchema, input, "Revise os dados da turma.");
  await requireTeacher(context, data.teacherMembershipId, tx);
  const service = await requireBookableService(context, data.serviceId, {
    db: tx,
    allowInactiveId: current?.serviceId,
  });
  await requireBookableLocation(context, data.locationId, {
    db: tx,
    allowInactiveId: current?.locationId,
  });
  if (service.format === "INDIVIDUAL" && data.capacity !== 1) {
    throw new ValidationError("Serviço individual comporta um aluno.", {
      capacity: ["Para um serviço individual, a capacidade é 1 aluno."],
    });
  }
  return { data, service };
}

export async function createClass(
  context: OrganizationContext,
  input: unknown,
  tx?: Prisma.TransactionClient,
) {
  const run = async (db: Prisma.TransactionClient) => {
    const { data, service } = await validateClassInput(db, context, input);
    const { id } = await insertClass(
      db,
      {
        organizationId: orgId(context),
        name: data.name,
        description: data.description,
        serviceId: service.id,
        modalityId: service.modalityId,
        locationId: data.locationId,
        teacherMembershipId: data.teacherMembershipId,
        capacity: data.capacity,
        durationMinutes: data.durationMinutes,
        startDate: toDateOnly(data.startDate),
        endDate: data.endDate ? toDateOnly(data.endDate) : null,
      },
      data.schedules.map((slot) => ({ weekday: slot.weekday, startMinute: slot.startTime })),
    );
    const row = await requireLockedClass(db, context, id);
    const generation = await generateOccurrences(db, context, row);
    return { classId: id, generation };
  };
  if (tx) return run(tx);
  return prisma.$transaction(run, TRANSACTION_OPTIONS);
}

/**
 * Updates the class and re-syncs its future: occurrences that still follow
 * the schedule (future, scheduled, never edited, without attendance) are
 * rebuilt from the new rules. Past, completed, canceled or manually changed
 * lessons are preserved.
 */
export async function updateClass(context: OrganizationContext, classId: string, input: unknown) {
  return prisma.$transaction(async (tx) => {
    const current = await requireLockedClass(tx, context, classId);
    if (current.status === "ENDED") {
      throw new ConflictError("CLASS_ENDED", "Turma encerrada não pode ser editada.");
    }
    const { data, service } = await validateClassInput(tx, context, input, current);
    const enrolled = await countActiveEnrollments(tx, classId);
    if (data.capacity < enrolled) {
      throw new ValidationError("Capacidade menor que o número de matriculados.", {
        capacity: [`A turma tem ${enrolled} alunos matriculados.`],
      });
    }

    await updateClassRow(tx, orgId(context), classId, {
      name: data.name,
      description: data.description,
      serviceId: service.id,
      modalityId: service.modalityId,
      locationId: data.locationId,
      teacherMembershipId: data.teacherMembershipId,
      capacity: data.capacity,
      durationMinutes: data.durationMinutes,
      startDate: toDateOnly(data.startDate),
      endDate: data.endDate ? toDateOnly(data.endDate) : null,
    });
    await replaceSchedules(
      tx,
      classId,
      data.schedules.map((slot) => ({ weekday: slot.weekday, startMinute: slot.startTime })),
    );
    const removed = await deleteFutureGeneratedLessons(tx, context, classId, new Date());
    const row = await requireLockedClass(tx, context, classId);
    const generation = await generateOccurrences(tx, context, row);
    return { classId, removed: removed.count, generation };
  }, TRANSACTION_OPTIONS);
}

/**
 * ACTIVE ⇄ INACTIVE pauses or resumes generation; ENDED is final and also
 * ends the active enrollments. Pausing or ending removes only the future
 * occurrences that still follow the schedule.
 */
export async function setClassStatus(
  context: OrganizationContext,
  classId: string,
  status: unknown,
) {
  const next = parseInput(classStatusSchema, status);
  return prisma.$transaction(async (tx) => {
    const row = await requireLockedClass(tx, context, classId);
    if (row.status === "ENDED") {
      throw new ConflictError("CLASS_ENDED", "Turma encerrada não pode ser reativada.");
    }
    if (row.status === next) return { classId, removed: 0, generation: null };

    if (next === "ACTIVE") {
      await requireBookableService(context, row.serviceId, { db: tx });
      await requireBookableLocation(context, row.locationId, { db: tx });
      await updateClassRow(tx, orgId(context), classId, { status: "ACTIVE" });
      const generation = await generateOccurrences(tx, context, { ...row, status: "ACTIVE" });
      return { classId, removed: 0, generation };
    }

    const removed = await deleteFutureGeneratedLessons(tx, context, classId, new Date());
    if (next === "ENDED") {
      const endDate = today(context);
      const enrollments = await findEnrollments(tx, orgId(context), { classId, status: "ACTIVE" });
      for (const enrollment of enrollments) {
        await cancelFutureBookings(tx, context, {
          studentId: enrollment.studentId,
          enrollmentId: enrollment.id,
        });
      }
      await endEnrollmentRows(
        tx,
        orgId(context),
        { classId },
        { endDate: toDateOnly(endDate), reason: "Turma encerrada" },
      );
      const startDate = fromDateOnly(row.startDate);
      await updateClassRow(tx, orgId(context), classId, {
        status: "ENDED",
        endedAt: new Date(),
        endDate: toDateOnly(endDate < startDate ? startDate : endDate),
      });
    } else {
      await updateClassRow(tx, orgId(context), classId, { status: "INACTIVE" });
    }
    return { classId, removed: removed.count, generation: null };
  }, TRANSACTION_OPTIONS);
}

// Enrollments -------------------------------------------------------------------

/**
 * Enrolls a student (capacity and duplicates checked under the class lock) and
 * books him into the class's future lessons, reporting the ones skipped.
 */
export async function enrollStudent(
  context: OrganizationContext,
  classId: string,
  studentId: string,
  tx?: Prisma.TransactionClient,
) {
  const run = async (db: Prisma.TransactionClient) => {
    const row = await requireLockedClass(db, context, classId);
    if (row.status !== "ACTIVE") {
      throw new ConflictError("CLASS_NOT_ACTIVE", "Só é possível matricular em turmas ativas.");
    }
    const [student] = await requireStudents(context, [studentId], { db, activeOnly: true });
    if (await findActiveEnrollment(db, classId, student.id)) {
      throw new ConflictError(
        "ALREADY_ENROLLED",
        `${student.name} já está matriculado nesta turma.`,
      );
    }
    if ((await countActiveEnrollments(db, classId)) >= row.capacity) {
      throw new ConflictError("CLASS_FULL", "Turma lotada: não há vagas disponíveis.");
    }
    const { id: enrollmentId } = await insertEnrollment(db, {
      organizationId: orgId(context),
      classId,
      studentId: student.id,
      startDate: toDateOnly(today(context)),
    });
    const booking = await bookEnrollmentIntoFutureLessons(db, context, {
      classId,
      enrollmentId,
      student,
    });
    return { enrollmentId, ...booking };
  };
  if (tx) return run(tx);
  return prisma.$transaction(run, TRANSACTION_OPTIONS);
}

/** Ends an enrollment (history kept) and frees the student's future spots in the class. */
export async function endEnrollment(
  context: OrganizationContext,
  enrollmentId: string,
  input: unknown = {},
) {
  const { reason } = parseInput(endEnrollmentSchema, input);
  return prisma.$transaction(async (tx) => {
    const enrollment = isUuid(enrollmentId)
      ? await findEnrollment(tx, orgId(context), enrollmentId)
      : null;
    if (!enrollment) throw new NotFoundError("Matrícula não encontrada.");
    await requireLockedClass(tx, context, enrollment.classId);
    if (enrollment.status !== "ACTIVE") {
      throw new ConflictError("ENROLLMENT_ENDED", "Esta matrícula já foi encerrada.");
    }
    const freed = await cancelFutureBookings(tx, context, {
      studentId: enrollment.studentId,
      enrollmentId: enrollment.id,
    });
    await endEnrollmentRows(
      tx,
      orgId(context),
      { id: enrollment.id },
      { endDate: toDateOnly(today(context)), reason },
    );
    return { enrollmentId, freedLessons: freed.count };
  }, TRANSACTION_OPTIONS);
}

/**
 * Deactivates a student keeping all history: ends his active enrollments and
 * releases his future bookings (lessons that already happened are untouched).
 */
export async function deactivateStudent(context: OrganizationContext, studentId: string) {
  await getStudent(context, studentId);
  return prisma.$transaction(async (tx) => {
    const [student] = await requireStudents(context, [studentId], { db: tx });
    if (student.status === "INACTIVE") return { endedEnrollments: 0, freedLessons: 0 };

    const enrollments = await findEnrollments(tx, orgId(context), {
      studentId: student.id,
      status: "ACTIVE",
    });
    for (const classId of [...new Set(enrollments.map((item) => item.classId))].sort()) {
      await lockClass(tx, orgId(context), classId);
    }
    const ended = await endEnrollmentRows(
      tx,
      orgId(context),
      { studentId: student.id },
      { endDate: toDateOnly(today(context)), reason: "Aluno desativado" },
    );
    const freed = await cancelFutureBookings(tx, context, { studentId: student.id });
    await setStudentStatus(context, student.id, "INACTIVE", tx);
    return { endedEnrollments: ended.count, freedLessons: freed.count };
  }, TRANSACTION_OPTIONS);
}

/** Human-readable lines of a generation report (for UI feedback). */
export function describeGeneration(report: GenerationReport, timeZone: string): string[] {
  return [
    ...report.skipped.map(
      (item) => `${formatDateTime(item.startsAt, timeZone)} não foi criada: ${item.reason}`,
    ),
    ...report.studentsLeftOut.map(
      (item) => `${formatDateTime(item.startsAt, timeZone)}: ${item.reason} Aluno não incluído.`,
    ),
  ];
}
