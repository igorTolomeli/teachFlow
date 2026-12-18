import { z } from "zod";

import type { AttendanceStatus, LessonStatus } from "@/generated/prisma/enums";
import { isLocalDate, parseTime } from "@/lib/local-time";
import { integerField, optionalId, optionalText, requiredId } from "@/lib/schema-fields";

export const LESSON_STATUSES = [
  "SCHEDULED",
  "COMPLETED",
  "CANCELED",
] as const satisfies readonly LessonStatus[];

export const ATTENDANCE_STATUSES = [
  "PRESENT",
  "ABSENT",
  "EXCUSED",
] as const satisfies readonly AttendanceStatus[];

export const MAX_RANGE_DAYS = 62;

export const localDateSchema = z
  .string({ error: "Informe a data." })
  .trim()
  .refine(isLocalDate, "Data inválida.");

export const timeSchema = z
  .string({ error: "Informe o horário." })
  .trim()
  .transform((value, ctx) => {
    const minutes = parseTime(value);
    if (minutes === null) {
      ctx.addIssue({ code: "custom", message: "Horário inválido (use HH:MM)." });
      return z.NEVER;
    }
    return minutes;
  });

const studentIdsSchema = z
  .union([z.array(z.string()), z.string()])
  .optional()
  .transform((value) => {
    const list = value === undefined ? [] : Array.isArray(value) ? value : [value];
    return [...new Set(list.map((id) => id.trim()).filter(Boolean))];
  });

const optionalInteger = (label: string, min: number, max: number) =>
  z
    .union([z.literal(""), integerField(label, min, max)])
    .nullish()
    .transform((value) => (typeof value === "number" ? value : null));

/** When the lesson happens. Duration falls back to the service's duration. */
const timingFields = {
  date: localDateSchema,
  startTime: timeSchema,
  durationMinutes: optionalInteger("a duração (minutos)", 5, 1440),
};

export const createLessonSchema = z.object({
  serviceId: requiredId("Selecione o serviço."),
  locationId: requiredId("Selecione o local."),
  teacherMembershipId: requiredId("Selecione o professor."),
  ...timingFields,
  capacity: optionalInteger("a capacidade", 1, 500),
  title: optionalText(120),
  notes: optionalText(2000),
  studentIds: studentIdsSchema,
});

export const updateLessonSchema = z.object({
  locationId: requiredId("Selecione o local."),
  teacherMembershipId: requiredId("Selecione o professor."),
  ...timingFields,
  capacity: optionalInteger("a capacidade", 1, 500),
  title: optionalText(120),
  notes: optionalText(2000),
});

export const makeupLessonSchema = z.object({
  locationId: optionalId("Selecione o local."),
  ...timingFields,
  notes: optionalText(2000),
});

export const cancelLessonSchema = z.object({ reason: optionalText(300) });

export const attendanceEntriesSchema = z
  .array(
    z.object({
      studentId: requiredId("Aluno inválido."),
      attendance: z.enum(ATTENDANCE_STATUSES).nullable(),
    }),
  )
  .min(1, "Informe a presença de pelo menos um aluno.");

export const lessonRangeSchema = z
  .object({
    from: localDateSchema,
    to: localDateSchema,
    modalityId: optionalId("Modalidade inválida."),
    locationId: optionalId("Local inválido."),
    teacherMembershipId: optionalId("Professor inválido."),
    classId: optionalId("Turma inválida."),
    status: z
      .union([z.literal(""), z.enum(LESSON_STATUSES)])
      .nullish()
      .transform((value) => (value ? value : null)),
  })
  .refine((value) => value.to >= value.from, { message: "Período inválido.", path: ["to"] });

export const availabilitySchema = z.object({
  teacherMembershipId: requiredId("Selecione o professor."),
  locationId: optionalId("Local inválido."),
  studentIds: studentIdsSchema,
  date: localDateSchema,
  startTime: timeSchema,
  durationMinutes: integerField("a duração (minutos)", 5, 1440),
  excludeLessonId: optionalId("Aula inválida."),
});

export const freeSlotsSchema = z
  .object({
    teacherMembershipId: requiredId("Selecione o professor."),
    locationId: optionalId("Local inválido."),
    from: localDateSchema,
    to: localDateSchema,
    durationMinutes: integerField("a duração (minutos)", 5, 1440),
    /** Working window of each day, in local time (no working-hours model yet). */
    dayStart: timeSchema,
    dayEnd: timeSchema,
    stepMinutes: integerField("o intervalo (minutos)", 5, 240).default(30),
  })
  .refine((value) => value.to >= value.from, { message: "Período inválido.", path: ["to"] })
  .refine((value) => value.dayEnd > value.dayStart, {
    message: "O fim do expediente deve ser depois do início.",
    path: ["dayEnd"],
  });

export type CreateLessonInput = z.input<typeof createLessonSchema>;
export type UpdateLessonInput = z.input<typeof updateLessonSchema>;
export type LessonRangeInput = z.input<typeof lessonRangeSchema>;
