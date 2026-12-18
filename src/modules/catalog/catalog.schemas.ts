import { z } from "zod";

import type { ActiveStatus, ServiceFormat } from "@/generated/prisma/enums";
import { MAX_PRICE_CENTS, parseMoneyToCents } from "@/lib/money";
import {
  checkbox,
  integerField,
  optionalText,
  requiredId,
  requiredText,
} from "@/lib/schema-fields";

export const ACTIVE_STATUSES = ["ACTIVE", "INACTIVE"] as const satisfies readonly ActiveStatus[];
export const SERVICE_FORMATS = ["INDIVIDUAL", "GROUP"] as const satisfies readonly ServiceFormat[];

export const MAX_CAPACITY = 500;

export const activeStatusSchema = z.enum(ACTIVE_STATUSES, { error: "Status inválido." });

export const modalityInputSchema = z.object({
  name: requiredText("o nome da modalidade", 2, 80),
  description: optionalText(500),
});

const priceField = z.union([z.string(), z.number()]).transform((value, ctx) => {
  const cents =
    typeof value === "number"
      ? Number.isSafeInteger(value) && value >= 0 && value <= MAX_PRICE_CENTS
        ? value
        : null
      : parseMoneyToCents(value);
  if (cents === null) {
    ctx.addIssue({ code: "custom", message: "Informe um valor válido, por exemplo 150,00." });
    return z.NEVER;
  }
  return cents;
});

export const serviceInputSchema = z
  .object({
    modalityId: requiredId("Selecione a modalidade."),
    name: requiredText("o nome do serviço", 2, 80),
    description: optionalText(500),
    format: z.enum(SERVICE_FORMATS, { error: "Selecione o formato." }),
    durationMinutes: integerField("a duração (minutos)", 5, 1440),
    capacity: z
      .union([z.literal(""), integerField("a capacidade", 1, MAX_CAPACITY)])
      .nullish()
      .transform((value) => (typeof value === "number" ? value : null)),
    /** String typed in the form ("150,00") or integer cents. */
    price: priceField,
  })
  .transform((value, ctx) => {
    if (value.format === "INDIVIDUAL") return { ...value, capacity: 1 };
    if (value.capacity === null || value.capacity < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["capacity"],
        message: "Aulas coletivas precisam de capacidade de pelo menos 2 alunos.",
      });
      return z.NEVER;
    }
    return { ...value, capacity: value.capacity };
  });

export const locationInputSchema = z.object({
  name: requiredText("o nome do local", 2, 80),
  address: optionalText(300),
  notes: optionalText(1000),
  allowsConcurrentLessons: checkbox,
});

export type ModalityInput = z.input<typeof modalityInputSchema>;
export type ServiceInput = z.input<typeof serviceInputSchema>;
export type LocationInput = z.input<typeof locationInputSchema>;
