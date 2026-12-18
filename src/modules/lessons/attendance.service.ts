import "server-only";

import type { AttendanceStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/database/prisma";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { localDaysRange } from "@/lib/local-time";
import { isUuid, parseInput } from "@/lib/validation";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import { TRANSACTION_OPTIONS } from "./lesson-scheduling";
import {
  findAttendanceRows,
  findLesson,
  lockLesson,
  updateParticipantRow,
} from "./lesson.repository";
import { attendanceEntriesSchema, localDateSchema } from "./lesson.schemas";
import { getLesson } from "./lesson.service";

/**
 * Records or edits attendance of a lesson in one transaction. Only students
 * booked in that lesson can receive attendance; `null` clears a record.
 * Allowed once the lesson has started and while it is not canceled.
 */
export async function recordAttendance(
  context: OrganizationContext,
  lessonId: string,
  entries: unknown,
) {
  const data = parseInput(attendanceEntriesSchema, entries, "Revise a lista de presença.");
  if (new Set(data.map((entry) => entry.studentId)).size !== data.length) {
    throw new ValidationError("Aluno repetido na lista de presença.");
  }

  await prisma.$transaction(async (tx) => {
    if (!isUuid(lessonId) || !(await lockLesson(tx, context.organization.id, lessonId))) {
      throw new NotFoundError("Aula não encontrada.");
    }
    const lesson = await findLesson(context.organization.id, lessonId, tx);
    if (!lesson) throw new NotFoundError("Aula não encontrada.");
    if (lesson.status === "CANCELED") {
      throw new ConflictError("LESSON_CANCELED", "Aula cancelada não recebe presença.");
    }
    if (lesson.startsAt.getTime() > Date.now()) {
      throw new ConflictError(
        "LESSON_NOT_STARTED",
        "A presença pode ser registrada a partir do início da aula.",
      );
    }

    const booked = new Map(
      lesson.participants
        .filter((participant) => participant.status === "BOOKED")
        .map((participant) => [participant.studentId, participant]),
    );
    const now = new Date();
    for (const entry of data) {
      const participant = booked.get(entry.studentId);
      if (!participant) {
        throw new ValidationError("Aluno fora da aula.", {
          studentId: ["Só alunos que participam desta aula podem receber presença."],
        });
      }
      if (participant.attendance === entry.attendance) continue;
      await updateParticipantRow(tx, participant.id, {
        attendance: entry.attendance,
        attendanceRecordedAt: entry.attendance ? now : null,
      });
    }
  }, TRANSACTION_OPTIONS);

  return getLesson(context, lessonId);
}

export type AttendanceSummary = {
  present: number;
  absent: number;
  excused: number;
  unrecorded: number;
  total: number;
  /** Present / (present + absent + excused), 0–100; null without records. */
  rate: number | null;
};

function summarize(rows: { attendance: AttendanceStatus | null }[]): AttendanceSummary {
  const summary = { present: 0, absent: 0, excused: 0, unrecorded: 0, total: rows.length };
  for (const row of rows) {
    if (row.attendance === "PRESENT") summary.present += 1;
    else if (row.attendance === "ABSENT") summary.absent += 1;
    else if (row.attendance === "EXCUSED") summary.excused += 1;
    else summary.unrecorded += 1;
  }
  const recorded = summary.present + summary.absent + summary.excused;
  return { ...summary, rate: recorded ? Math.round((summary.present / recorded) * 100) : null };
}

function attendanceWindow(context: OrganizationContext, from?: string, to?: string) {
  const timeZone = context.organization.timezone;
  const start = from
    ? localDaysRange(parseInput(localDateSchema, from), parseInput(localDateSchema, from), timeZone)
        .start
    : undefined;
  const now = new Date();
  const end = to
    ? localDaysRange(parseInput(localDateSchema, to), parseInput(localDateSchema, to), timeZone).end
    : now;
  return { start, end: end < now ? end : now };
}

/** Frequency of one student or one class in a period (lessons that already started). */
export async function getAttendanceSummary(
  context: OrganizationContext,
  filter: { studentId?: string; classId?: string; from?: string; to?: string },
): Promise<AttendanceSummary> {
  if (
    (filter.studentId && !isUuid(filter.studentId)) ||
    (filter.classId && !isUuid(filter.classId))
  ) {
    return summarize([]);
  }
  const rows = await findAttendanceRows(context.organization.id, {
    studentId: filter.studentId,
    classId: filter.classId,
    ...attendanceWindow(context, filter.from, filter.to),
  });
  return summarize(rows);
}

/** Frequency per student of a class in a period. */
export async function getClassAttendanceByStudent(
  context: OrganizationContext,
  classId: string,
  period: { from?: string; to?: string } = {},
) {
  if (!isUuid(classId)) return [];
  const rows = await findAttendanceRows(context.organization.id, {
    classId,
    ...attendanceWindow(context, period.from, period.to),
  });
  const byStudent = new Map<string, { name: string; rows: typeof rows }>();
  for (const row of rows) {
    const entry = byStudent.get(row.studentId) ?? { name: row.student.name, rows: [] };
    entry.rows.push(row);
    byStudent.set(row.studentId, entry);
  }
  return [...byStudent.entries()]
    .map(([studentId, entry]) => ({ studentId, name: entry.name, ...summarize(entry.rows) }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}
