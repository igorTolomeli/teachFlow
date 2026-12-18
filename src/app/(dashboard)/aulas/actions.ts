"use server";

import { formatDateTime } from "@/lib/dates";
import { lessonPath } from "@/lib/routes";
import { recordAttendance } from "@/modules/lessons/attendance.service";
import {
  addLessonParticipant,
  cancelLesson,
  completeLesson,
  createLesson,
  moveLessonParticipant,
  removeLessonParticipant,
  scheduleMakeupLesson,
  updateLesson,
} from "@/modules/lessons/lesson.service";

import { texts, type FormState } from "../_lib/form-state";
import { runAction } from "../_lib/run-action";

const ATTENDANCE_FIELD = "attendance-";

export async function createLessonAction(_previous: FormState, formData: FormData) {
  const studentIds = texts(formData, "studentIds");
  return runAction(
    "createLesson",
    formData,
    (context, values) => createLesson(context, { ...values, studentIds }),
    {
      message: (lesson, context) =>
        `Aula agendada para ${formatDateTime(lesson.startsAt, context.organization.timezone)}.`,
      next: (lesson) => lessonPath(lesson.id),
    },
  );
}

export async function updateLessonAction(id: string, _previous: FormState, formData: FormData) {
  return runAction(
    "updateLesson",
    formData,
    (context, values) => updateLesson(context, id, values),
    {
      message: "Aula atualizada.",
      next: () => lessonPath(id),
    },
  );
}

export async function cancelLessonAction(id: string, _previous: FormState, formData: FormData) {
  return runAction(
    "cancelLesson",
    formData,
    (context, values) => cancelLesson(context, id, { reason: values.reason }),
    { message: "Aula cancelada. Você pode agendar uma reposição." },
  );
}

export async function completeLessonAction(id: string) {
  return runAction("completeLesson", null, (context) => completeLesson(context, id), {
    message: "Aula marcada como realizada.",
  });
}

export async function makeupLessonAction(id: string, _previous: FormState, formData: FormData) {
  return runAction(
    "scheduleMakeupLesson",
    formData,
    (context, values) => scheduleMakeupLesson(context, id, values),
    {
      message: "Reposição agendada.",
      next: (lesson) => lessonPath(lesson.id),
    },
  );
}

export async function addParticipantAction(id: string, _previous: FormState, formData: FormData) {
  return runAction(
    "addLessonParticipant",
    formData,
    (context, values) => addLessonParticipant(context, id, values.studentId ?? ""),
    { message: "Aluno adicionado à aula." },
  );
}

export async function removeParticipantAction(id: string, studentId: string) {
  return runAction(
    "removeLessonParticipant",
    null,
    (context) => removeLessonParticipant(context, id, studentId),
    { message: "Aluno removido da aula. A vaga foi liberada." },
  );
}

export async function moveParticipantAction(
  fromLessonId: string,
  studentId: string,
  _previous: FormState,
  formData: FormData,
) {
  return runAction(
    "moveLessonParticipant",
    formData,
    (context, values) =>
      moveLessonParticipant(context, {
        fromLessonId,
        toLessonId: values.toLessonId ?? "",
        studentId,
      }),
    { message: "Aluno remarcado para a outra aula." },
  );
}

/** Fields `attendance-<studentId>` with PRESENT / ABSENT / EXCUSED or empty (not recorded). */
export async function recordAttendanceAction(id: string, _previous: FormState, formData: FormData) {
  const entries = [...formData.entries()].flatMap(([key, value]) =>
    key.startsWith(ATTENDANCE_FIELD) && typeof value === "string"
      ? [{ studentId: key.slice(ATTENDANCE_FIELD.length), attendance: value === "" ? null : value }]
      : [],
  );
  return runAction(
    "recordAttendance",
    formData,
    (context) => recordAttendance(context, id, entries),
    {
      message: "Presença salva.",
    },
  );
}
