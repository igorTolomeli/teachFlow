"use server";

import { formatDateTime } from "@/lib/dates";
import { classPath } from "@/lib/routes";
import {
  createClass,
  describeGeneration,
  endEnrollment,
  enrollStudent,
  generateClassLessons,
  setClassStatus,
  updateClass,
  type GenerationReport,
} from "@/modules/classes/class.service";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import type { FormState } from "../_lib/form-state";
import { runAction } from "../_lib/run-action";

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

/** Form fields `day-N` (checkbox) and `time-N` become the weekly schedule. */
function classInput(values: Record<string, string>) {
  return {
    ...values,
    schedules: WEEKDAYS.filter((weekday) => values[`day-${weekday}`] === "on").map((weekday) => ({
      weekday,
      startTime: values[`time-${weekday}`] ?? "",
    })),
  };
}

function generationMessage(prefix: string, report: GenerationReport | null) {
  if (!report) return prefix;
  if (report.created === 0) return `${prefix} Nenhuma aula nova a gerar.`;
  return `${prefix} ${report.created} aula(s) gerada(s).`;
}

function generationDetails(report: GenerationReport | null, context: OrganizationContext) {
  return report ? describeGeneration(report, context.organization.timezone) : [];
}

export async function createClassAction(_previous: FormState, formData: FormData) {
  return runAction(
    "createClass",
    formData,
    (context, values) => createClass(context, classInput(values)),
    {
      message: (result) => generationMessage("Turma criada.", result.generation),
      details: (result, context) => generationDetails(result.generation, context),
      next: (result) => classPath(result.classId),
    },
  );
}

export async function updateClassAction(id: string, _previous: FormState, formData: FormData) {
  return runAction(
    "updateClass",
    formData,
    (context, values) => updateClass(context, id, classInput(values)),
    {
      message: (result) => generationMessage("Turma atualizada.", result.generation),
      details: (result, context) => generationDetails(result.generation, context),
      next: () => classPath(id),
    },
  );
}

export async function generateLessonsAction(id: string) {
  return runAction("generateClassLessons", null, (context) => generateClassLessons(context, id), {
    message: (report) => generationMessage("Agenda da turma atualizada.", report),
    details: generationDetails,
  });
}

export async function setClassStatusAction(id: string, status: "ACTIVE" | "INACTIVE" | "ENDED") {
  const prefix = {
    ACTIVE: "Turma reativada.",
    INACTIVE: "Turma pausada.",
    ENDED: "Turma encerrada.",
  }[status];
  return runAction("setClassStatus", null, (context) => setClassStatus(context, id, status), {
    message: (result) =>
      result.generation
        ? generationMessage(prefix, result.generation)
        : result.removed
          ? `${prefix} ${result.removed} aula(s) futura(s) removida(s) da agenda.`
          : prefix,
    details: (result, context) => generationDetails(result.generation, context),
  });
}

export async function enrollStudentAction(
  classId: string,
  _previous: FormState,
  formData: FormData,
) {
  return runAction(
    "enrollStudent",
    formData,
    (context, values) => enrollStudent(context, classId, values.studentId ?? ""),
    {
      message: (result) =>
        result.booked
          ? `Aluno matriculado e incluído em ${result.booked} aula(s) futura(s).`
          : "Aluno matriculado.",
      details: (result, context) =>
        result.skipped.map(
          (item) =>
            `${formatDateTime(item.startsAt, context.organization.timezone)}: ${item.reason}`,
        ),
    },
  );
}

export async function endEnrollmentAction(
  enrollmentId: string,
  _previous: FormState,
  formData: FormData,
) {
  return runAction(
    "endEnrollment",
    formData,
    (context, values) => endEnrollment(context, enrollmentId, { reason: values.reason }),
    {
      message: (result) =>
        result.freedLessons
          ? `Matrícula encerrada. ${result.freedLessons} vaga(s) futura(s) liberada(s).`
          : "Matrícula encerrada.",
    },
  );
}
