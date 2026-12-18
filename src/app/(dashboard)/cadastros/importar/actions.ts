"use server";

import { requireOrganizationContext } from "@/lib/auth/session";
import { DomainError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { analyzeSpreadsheet, executeImport, previewImport } from "@/modules/import/import.service";

function failure(error: unknown) {
  if (!(error instanceof DomainError)) {
    logger.error("import.action_failed", {
      name: error instanceof Error ? error.name : "unknown",
      message: error instanceof Error ? error.message : "unknown",
    });
  }
  return {
    ok: false as const,
    message:
      error instanceof DomainError ? error.message : "Não foi possível concluir a importação.",
  };
}

export async function analyzeImportAction(formData: FormData) {
  const { context } = await requireOrganizationContext();
  const file = formData.get("arquivo");
  if (!(file instanceof File))
    return { ok: false as const, message: "Selecione um arquivo .xlsx ou .csv." };
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    return { ok: true as const, analysis: await analyzeSpreadsheet(context, file.name, bytes) };
  } catch (error) {
    return failure(error);
  }
}

export async function previewImportAction(input: unknown) {
  const { context } = await requireOrganizationContext();
  try {
    return { ok: true as const, preview: await previewImport(context, input) };
  } catch (error) {
    return failure(error);
  }
}

export async function executeImportAction(input: unknown) {
  const { context } = await requireOrganizationContext();
  try {
    return { ok: true as const, result: await executeImport(context, input) };
  } catch (error) {
    return failure(error);
  }
}
