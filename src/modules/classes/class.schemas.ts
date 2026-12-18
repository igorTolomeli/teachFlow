import { z } from "zod";

import type { ClassStatus } from "@/generated/prisma/enums";
import { isLocalDate, parseTime } from "@/lib/local-time";
import { integerField, optionalText, requiredId, requiredText } from "@/lib/schema-fields";

export const CLASS_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "ENDED",
] as const satisfies readonly ClassStatus[];

export const WEEKDAY_LABELS = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
] as const;

/** Display order of the week in the form (Monday first). */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const scheduleSlotSchema = z.object({
  weekday: z.coerce.number().int().min(0).max(6),
  startTime: z
    .string({ error: "Informe o horário." })
    .trim()
    .transform((value, ctx) => {
      const minutes = parseTime(value);
      if (minutes === null) {
        ctx.addIssue({ code: "custom", message: "Horário inválido (use HH:MM)." });
        return z.NEVER;
      }
      return minutes;
    }),
});

const localDate = z
  .string({ error: "Informe a data." })
  .trim()
  .refine(isLocalDate, "Data inválida.");

export const classInputSchema = z
  .object({
    name: requiredText("o nome da turma", 2, 120),
    description: optionalText(1000),
    serviceId: requiredId("Selecione o serviço."),
    locationId: requiredId("Selecione o local."),
    teacherMembershipId: requiredId("Selecione o professor."),
    capacity: integerField("a capacidade", 1, 500),
    durationMinutes: integerField("a duração (minutos)", 5, 1440),
    startDate: localDate,
    endDate: z
      .union([z.literal(""), localDate])
      .nullish()
      .transform((value) => (value ? value : null)),
    schedules: z
      .array(scheduleSlotSchema, { error: "Escolha os dias e horários." })
      .min(1, "Escolha pelo menos um dia da semana."),
  })
  .superRefine((value, ctx) => {
    if (value.endDate && value.endDate < value.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "A data de término deve ser igual ou posterior ao início.",
      });
    }
    const byDay = new Map<number, number[]>();
    for (const slot of value.schedules) {
      byDay.set(slot.weekday, [...(byDay.get(slot.weekday) ?? []), slot.startTime]);
    }
    for (const starts of byDay.values()) {
      const sorted = [...starts].sort((a, b) => a - b);
      for (let index = 1; index < sorted.length; index += 1) {
        if (sorted[index] - sorted[index - 1] < value.durationMinutes) {
          ctx.addIssue({
            code: "custom",
            path: ["schedules"],
            message: "Há horários sobrepostos no mesmo dia.",
          });
          return;
        }
      }
    }
    for (const slot of value.schedules) {
      if (slot.startTime + value.durationMinutes > 24 * 60) {
        ctx.addIssue({
          code: "custom",
          path: ["schedules"],
          message: "A aula precisa terminar no mesmo dia em que começa.",
        });
        return;
      }
    }
  });

export const classStatusSchema = z.enum(CLASS_STATUSES, { error: "Status inválido." });

export const endEnrollmentSchema = z.object({ reason: optionalText(200) });

export type ClassInput = z.input<typeof classInputSchema>;
