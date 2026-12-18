import { z } from "zod";

export const IMPORT_ENTITIES = [
  "STUDENT",
  "MODALITY",
  "SERVICE",
  "CLASS",
  "ENROLLMENT",
  "CHARGE",
  "PAYMENT",
] as const;

export type ImportEntity = (typeof IMPORT_ENTITIES)[number];

export const IMPORT_FIELDS = [
  "externalId",
  "name",
  "phone",
  "email",
  "birthDate",
  "notes",
  "description",
  "modality",
  "format",
  "durationMinutes",
  "capacity",
  "price",
  "service",
  "location",
  "teacher",
  "startDate",
  "weekday",
  "startTime",
  "student",
  "className",
  "amount",
  "dueDate",
  "charge",
  "paidOn",
  "method",
  "confirmation",
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];

export const IMPORT_ACTIONS = ["create", "skip", "link"] as const;
export type ImportAction = (typeof IMPORT_ACTIONS)[number];

export const MAX_IMPORT_BYTES = 1_000_000;
export const MAX_IMPORT_SHEETS = 12;
export const MAX_IMPORT_COLUMNS = 30;
export const MAX_IMPORT_ROWS = 300;

const cell = z.string().max(500);
const fieldName = z.enum(IMPORT_FIELDS).nullable();

export const sheetInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  entity: z.enum(IMPORT_ENTITIES).nullable(),
  columns: z
    .array(
      z.object({
        header: z.string().max(80),
        field: fieldName,
      }),
    )
    .max(MAX_IMPORT_COLUMNS),
  rows: z.array(z.array(cell).max(MAX_IMPORT_COLUMNS)).max(MAX_IMPORT_ROWS),
});

export const previewInputSchema = z.object({
  sheets: z.array(sheetInputSchema).max(MAX_IMPORT_SHEETS),
});

export const confirmRowSchema = z.object({
  sheet: z.string().max(80),
  index: z.number().int().nonnegative(),
  entity: z.enum(IMPORT_ENTITIES),
  action: z.enum(IMPORT_ACTIONS),
  linkToId: z.string().max(120).nullable(),
  values: z
    .object(Object.fromEntries(IMPORT_FIELDS.map((field) => [field, cell.optional()])))
    .strict(),
});

export const confirmInputSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  categories: z.array(z.enum(IMPORT_ENTITIES)).max(IMPORT_ENTITIES.length),
  financialConfirmed: z.boolean(),
  rows: z.array(confirmRowSchema).max(MAX_IMPORT_ROWS * 2),
});

export type SheetInput = z.infer<typeof sheetInputSchema>;
export type ConfirmInput = z.infer<typeof confirmInputSchema>;
