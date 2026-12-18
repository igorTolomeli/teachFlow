import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod/v4";

import { logger } from "@/lib/logger";

import { IMPORT_ENTITIES, IMPORT_FIELDS } from "./import.schemas";

const confidenceSchema = z.enum(["alta", "media", "baixa"]);

export const importAiSchema = z.object({
  sheets: z.array(
    z.object({
      name: z.string(),
      entity: z.enum(IMPORT_ENTITIES).nullable(),
      confidence: confidenceSchema,
      reason: z.string(),
      columns: z.array(
        z.object({
          header: z.string(),
          field: z.enum(IMPORT_FIELDS).nullable(),
          confidence: confidenceSchema,
          reason: z.string(),
          needsConfirmation: z.boolean(),
        }),
      ),
    }),
  ),
  relationships: z.array(
    z.object({
      fromSheet: z.string(),
      fromField: z.string(),
      toSheet: z.string(),
      toField: z.string(),
      confidence: confidenceSchema,
      reason: z.string(),
      needsConfirmation: z.boolean(),
    }),
  ),
  ambiguities: z.array(
    z.object({
      sheet: z.string(),
      header: z.string(),
      reason: z.string(),
    }),
  ),
});

export type ImportAiSuggestion = z.infer<typeof importAiSchema>;

export type SpreadsheetSketch = {
  name: string;
  headers: string[];
  samples: string[][];
};

const FINANCIAL_HEADERS = /valor|preco|preço|mensalidade|pagamento|cobranca|cobrança|saldo/i;
const NAME_HEADERS = /nome|aluno|cliente|professor/i;

export function maskImportSample(header: string, value: string) {
  const text = value.trim().slice(0, 40);
  if (!text) return "";
  if (FINANCIAL_HEADERS.test(header) || /r\$|\d+[.,]\d{2}/i.test(text)) return "0,00";
  if (NAME_HEADERS.test(header)) return "Nome";
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "a@exemplo.com")
    .replace(/\d{3,}/g, "000")
    .slice(0, 24);
}

export function sketchForAi(sheets: SpreadsheetSketch[]): SpreadsheetSketch[] {
  return sheets.map((sheet) => ({
    name: sheet.name.slice(0, 80),
    headers: sheet.headers.slice(0, 30).map((header) => header.slice(0, 80)),
    samples: sheet.samples
      .slice(0, 2)
      .map((row) =>
        sheet.headers
          .slice(0, 30)
          .map((header, index) => maskImportSample(header, row[index] ?? "")),
      ),
  }));
}

function aiConfig() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const model = process.env.OPENAI_IMPORT_MODEL?.trim() || "gpt-6-luna";
  if (!apiKey) return null;
  return { apiKey, model };
}

function failureKind(error: unknown) {
  const name = error instanceof Error ? error.name : "";
  const status =
    error && typeof error === "object" && "status" in error ? Number(error.status) : undefined;
  if (name === "AuthenticationError" || status === 401) return "auth";
  if (name === "RateLimitError" || status === 429) return "rate_limit";
  if (name === "APIConnectionTimeoutError" || name === "AbortError") return "timeout";
  return "unavailable";
}

/**
 * Asks OpenAI for a typed mapping suggestion. Never writes data.
 * Returns null when the key is missing or the provider fails.
 */
export async function interpretSpreadsheet(
  sheets: SpreadsheetSketch[],
): Promise<ImportAiSuggestion | null> {
  const config = aiConfig();
  if (!config || sheets.length === 0) return null;

  const client = new OpenAI({ apiKey: config.apiKey, timeout: 8_000, maxRetries: 1 });
  try {
    const response = await client.responses.parse({
      model: config.model,
      input: [
        {
          role: "system",
          content:
            "Você interpreta planilhas de professores de esporte para o TeachFlow. Use só cabeçalhos, nomes de aba e amostras mascaradas. Não invente dados. Marque needsConfirmation quando o campo for ambíguo. Campos permitidos: " +
            IMPORT_FIELDS.join(", ") +
            ". Entidades: " +
            IMPORT_ENTITIES.join(", ") +
            ".",
        },
        {
          role: "user",
          content: JSON.stringify({ sheets: sketchForAi(sheets) }),
        },
      ],
      text: { format: zodTextFormat(importAiSchema, "import_mapping") },
    });
    const parsed = importAiSchema.safeParse(response.output_parsed);
    if (!parsed.success) {
      logger.warn("import.ai_invalid_response", { issues: parsed.error.issues.length });
      return null;
    }
    return parsed.data;
  } catch (error) {
    logger.warn("import.ai_unavailable", {
      kind: failureKind(error),
      name: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}
