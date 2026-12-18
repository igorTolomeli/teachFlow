import { z } from "zod";

import { isLocalDate } from "@/lib/local-time";
import { optionalText, requiredText } from "@/lib/schema-fields";

import { normalizePhone } from "./phone";

export const phoneSchema = z
  .string({ error: "Informe o telefone." })
  .trim()
  .min(1, "Informe o telefone.")
  .transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (!phone) {
      ctx.addIssue({
        code: "custom",
        message: "Telefone inválido. Use DDD + número ou o formato internacional (+DDI).",
      });
      return z.NEVER;
    }
    return phone;
  });

const birthDateSchema = z
  .string()
  .trim()
  .nullish()
  .transform((value, ctx) => {
    if (!value) return null;
    if (!isLocalDate(value) || value < "1900-01-01") {
      ctx.addIssue({ code: "custom", message: "Data de nascimento inválida." });
      return z.NEVER;
    }
    return value;
  });

export const studentInputSchema = z.object({
  name: requiredText("o nome do aluno", 2, 120),
  phone: phoneSchema,
  email: z
    .union([z.literal(""), z.email({ error: "E-mail inválido." }).max(254)])
    .nullish()
    .transform((value) => (value ? value.toLowerCase() : null)),
  birthDate: birthDateSchema,
  notes: optionalText(2000),
});

export const STUDENT_STATUS_FILTERS = ["ACTIVE", "INACTIVE", "ALL"] as const;

export const studentFilterSchema = z.object({
  query: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((value) => value || undefined),
  status: z.enum(STUDENT_STATUS_FILTERS).catch("ACTIVE"),
});

export type StudentInput = z.input<typeof studentInputSchema>;
export type StudentFilter = z.input<typeof studentFilterSchema>;
