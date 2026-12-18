import { z } from "zod";

export type FieldErrors<T extends string = string> = Partial<Record<T, string>>;

/** Result of a server action rendered by forms and dialogs. */
export type FormState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: FieldErrors;
  values?: Record<string, string>;
  /** Warnings shown with the success message (e.g. occurrences skipped by conflicts). */
  details?: string[];
  /** Page to open after a successful submission. */
  next?: string;
};

/** First error message per field, for inline form feedback. */
export function firstFieldErrors<T extends string>(error: z.ZodError): FieldErrors<T> {
  const flattened = z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
  return Object.fromEntries(
    Object.entries(flattened).map(([field, messages]) => [field, messages?.[0]]),
  ) as FieldErrors<T>;
}
