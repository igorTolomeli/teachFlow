import { z } from "zod";

export const DEFAULT_TIMEZONE = "America/Sao_Paulo";
export const ORGANIZATION_NAME_MIN = 2;
export const ORGANIZATION_NAME_MAX = 120;

/** Returns the canonical IANA name (e.g. "america/sao_paulo" → "America/Sao_Paulo"), or null. */
export function normalizeTimeZone(value: string): string | null {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

export const createOrganizationSchema = z.object({
  name: z
    .string({ error: "Informe o nome da organização." })
    .trim()
    .min(ORGANIZATION_NAME_MIN, "O nome deve ter pelo menos 2 caracteres.")
    .max(ORGANIZATION_NAME_MAX, "O nome deve ter no máximo 120 caracteres."),
  timezone: z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      const normalized = normalizeTimeZone(value || DEFAULT_TIMEZONE);
      if (!normalized) {
        ctx.addIssue({ code: "custom", message: "Fuso horário inválido." });
        return z.NEVER;
      }
      return normalized;
    }),
});

export type CreateOrganizationInput = z.input<typeof createOrganizationSchema>;
