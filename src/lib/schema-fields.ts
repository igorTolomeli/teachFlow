import { z } from "zod";

/** Reusable Zod fields for inputs that arrive as form strings or typed values. */

export function requiredText(label: string, min: number, max: number) {
  return z
    .string({ error: `Informe ${label}.` })
    .trim()
    .min(min, min > 1 ? `Use pelo menos ${min} caracteres.` : `Informe ${label}.`)
    .max(max, `Use no máximo ${max} caracteres.`);
}

/** Empty strings become null, so clearing a field removes the stored value. */
export function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .nullish()
    .transform((value) => (value ? value : null));
}

export function requiredId(message: string) {
  return z.uuid({ error: message });
}

export function optionalId(message: string) {
  return z
    .union([z.literal(""), z.uuid({ error: message })])
    .nullish()
    .transform((value) => (value ? value : null));
}

/** HTML checkbox ("on" when checked, absent otherwise) or a boolean. */
export const checkbox = z
  .union([z.boolean(), z.enum(["on", "true", "false", ""])])
  .optional()
  .transform((value) => value === true || value === "on" || value === "true");

export function integerField(label: string, min: number, max: number) {
  return z.coerce
    .number({ error: `Informe ${label}.` })
    .int(`Informe um número inteiro para ${label}.`)
    .min(min, `O mínimo para ${label} é ${min}.`)
    .max(max, `O máximo para ${label} é ${max}.`);
}
