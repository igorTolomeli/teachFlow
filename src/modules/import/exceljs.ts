import "server-only";

import type ExcelJS from "exceljs";

type ExcelModule = typeof ExcelJS;

/** Node ESM exposes the CommonJS ExcelJS export on `default`; Vitest may hoist `Workbook`. */
export function resolveExcelJS(loaded: unknown): ExcelModule {
  const candidate = loaded as { Workbook?: unknown; default?: { Workbook?: unknown } };
  if (typeof candidate.Workbook === "function") return candidate as ExcelModule;
  if (typeof candidate.default?.Workbook === "function") return candidate.default as ExcelModule;
  throw new Error("ExcelJS.Workbook não está disponível neste ambiente.");
}

export async function loadExcelJS() {
  return resolveExcelJS(await import("exceljs"));
}
