import { DomainError, ValidationError } from "@/lib/errors";
import type { FormState } from "@/lib/forms";
import { logger } from "@/lib/logger";

export type { FormState };

const GENERIC_ERROR = "Não foi possível concluir a operação. Tente novamente.";

/** String fields of a submitted form (used to refill it after an error). */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION")) values[key] = value;
  }
  return values;
}

export function text(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

export function texts(formData: FormData, key: string): string[] {
  return formData.getAll(key).filter((value): value is string => typeof value === "string");
}

/** Translates a domain error into form feedback; unexpected errors are logged. */
export function failure(
  error: unknown,
  log: { action: string; organizationId: string },
  values?: Record<string, string>,
): FormState {
  if (error instanceof ValidationError) {
    const fieldErrors = Object.fromEntries(
      Object.entries(error.fieldErrors).flatMap(([field, messages]) =>
        messages?.[0] ? [[field, messages[0]]] : [],
      ),
    );
    const hasFieldErrors = Object.keys(fieldErrors).length > 0;
    return {
      message: hasFieldErrors ? "Revise os campos destacados." : error.message,
      fieldErrors,
      values,
    };
  }
  if (error instanceof DomainError) return { message: error.message, values };
  logger.error("Server action failed", { ...log, error });
  return { message: GENERIC_ERROR, values };
}
