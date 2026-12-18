import { z } from "zod";

import type { PaymentMethod } from "@/generated/prisma/enums";
import { isLocalDate } from "@/lib/local-time";
import { MAX_PRICE_CENTS, parseMoneyToCents } from "@/lib/money";
import { optionalId, optionalText, requiredId, requiredText } from "@/lib/schema-fields";

import { CHARGE_STATUSES } from "./financial-state";

export const PAYMENT_METHODS = [
  "CASH",
  "PIX",
  "TRANSFER",
  "CARD",
  "OTHER",
] as const satisfies readonly PaymentMethod[];

export const MAX_CHARGE_RANGE_DAYS = 366;

export const OVERVIEW_PERIODS = ["mes", "3m", "6m", "12m", "custom"] as const;
export type OverviewPeriod = (typeof OVERVIEW_PERIODS)[number];

export const localDateSchema = z
  .string({ error: "Informe a data." })
  .trim()
  .refine(isLocalDate, "Data inválida.");

/** String typed in a form ("150,00") or integer cents. Must be greater than zero. */
const positiveMoneyField = z.union([z.string(), z.number()]).transform((value, ctx) => {
  const cents =
    typeof value === "number"
      ? Number.isSafeInteger(value) && value > 0 && value <= MAX_PRICE_CENTS
        ? value
        : null
      : parseMoneyToCents(value);
  if (cents === null || cents <= 0) {
    ctx.addIssue({ code: "custom", message: "Informe um valor válido, por exemplo 150,00." });
    return z.NEVER;
  }
  return cents;
});

export const chargeInputSchema = z.object({
  studentId: requiredId("Selecione o aluno."),
  description: requiredText("a descrição da cobrança", 2, 200),
  amount: positiveMoneyField,
  dueDate: localDateSchema,
  notes: optionalText(2000),
  serviceId: optionalId("Serviço inválido."),
  classId: optionalId("Turma inválida."),
  lessonId: optionalId("Aula inválida."),
});

export const paymentInputSchema = z.object({
  amount: positiveMoneyField,
  paidOn: localDateSchema,
  method: z.enum(PAYMENT_METHODS, { error: "Selecione a forma de pagamento." }),
  notes: optionalText(1000),
});

export const cancelChargeSchema = z.object({ reason: optionalText(300) });

export const voidPaymentSchema = z.object({
  reason: requiredText("o motivo do estorno", 2, 300),
});

export const chargePeriodSchema = z
  .object({
    from: localDateSchema,
    to: localDateSchema,
    studentId: optionalId("Aluno inválido."),
    query: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((value) => value || undefined),
    dueDate: z
      .union([z.literal(""), localDateSchema])
      .nullish()
      .transform((value) => (value ? value : null)),
    status: z
      .union([z.literal(""), z.enum(CHARGE_STATUSES)])
      .nullish()
      .transform((value) => (value ? value : null)),
  })
  .refine((value) => value.to >= value.from, { message: "Período inválido.", path: ["to"] });

export const overviewPeriodSchema = z
  .object({
    preset: z.enum(OVERVIEW_PERIODS).default("mes"),
    from: z
      .union([z.literal(""), localDateSchema])
      .nullish()
      .transform((value) => (value ? value : null)),
    to: z
      .union([z.literal(""), localDateSchema])
      .nullish()
      .transform((value) => (value ? value : null)),
  })
  .superRefine((value, ctx) => {
    if (value.preset !== "custom") return;
    if (!value.from) {
      ctx.addIssue({ code: "custom", message: "Informe a data inicial.", path: ["from"] });
    }
    if (!value.to) {
      ctx.addIssue({ code: "custom", message: "Informe a data final.", path: ["to"] });
    }
    if (value.from && value.to && value.to < value.from) {
      ctx.addIssue({ code: "custom", message: "Período inválido.", path: ["to"] });
    }
  });

export const dateRangeSchema = z
  .object({
    from: localDateSchema,
    to: localDateSchema,
  })
  .refine((value) => value.to >= value.from, { message: "Período inválido.", path: ["to"] });

export type ChargeInput = z.input<typeof chargeInputSchema>;
export type PaymentInput = z.input<typeof paymentInputSchema>;
export type ChargePeriodInput = z.input<typeof chargePeriodSchema>;
export type OverviewPeriodInput = z.input<typeof overviewPeriodSchema>;
