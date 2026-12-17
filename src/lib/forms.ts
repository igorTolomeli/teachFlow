import { z } from "zod";

export type FieldErrors<T extends string = string> = Partial<Record<T, string>>;

/** First error message per field, for inline form feedback. */
export function firstFieldErrors<T extends string>(error: z.ZodError): FieldErrors<T> {
  const flattened = z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
  return Object.fromEntries(
    Object.entries(flattened).map(([field, messages]) => [field, messages?.[0]]),
  ) as FieldErrors<T>;
}
