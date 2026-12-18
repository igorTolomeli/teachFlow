import { z } from "zod";

import { ValidationError } from "./errors";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Validates untrusted input on the server; failures become a ValidationError. */
export function parseInput<T extends z.ZodType>(
  schema: T,
  input: unknown,
  message = "Revise os dados informados.",
): z.output<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(message, z.flattenError(parsed.error).fieldErrors);
  }
  return parsed.data;
}
