import "server-only";

import { createHash } from "node:crypto";

import { ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { isLocalDate } from "@/lib/local-time";

import { loadExcelJS } from "./exceljs";
import { parseCsv } from "./import.interpret";
import { prepareXlsxForExcelJS } from "./import.xlsx";
import {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  MAX_IMPORT_SHEETS,
} from "./import.schemas";

export type ParsedSheet = {
  name: string;
  rows: string[][];
  warnings: string[];
};

const XLSX = [0x50, 0x4b, 0x03, 0x04];
const XLS = [0xd0, 0xcf, 0x11, 0xe0];

function startsWith(bytes: Uint8Array, magic: number[]) {
  return magic.every((value, index) => bytes[index] === value);
}

function fileNameOf(name: string) {
  const base = name.split(/[/\\]/).pop()?.trim() || "planilha";
  return base.slice(0, 200);
}

function extensionOf(name: string) {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  return match?.[1]?.toLowerCase() ?? "";
}

function textOfNumber(value: number) {
  if (!Number.isFinite(value)) return "";
  if (Number.isInteger(value)) return String(value);
  const cents = Math.round(value * 100);
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  return `${sign}${Math.trunc(absolute / 100)},${String(absolute % 100).padStart(2, "0")}`;
}

function textOfDate(value: Date) {
  if (Number.isNaN(value.getTime())) return "";
  const iso = value.toISOString().slice(0, 10);
  return isLocalDate(iso) ? iso : "";
}

function cellText(value: unknown, warnings: string[], header: string) {
  if (value == null) return "";
  if (typeof value === "object" && value && "formula" in value) {
    warnings.push(
      `A coluna "${header || "sem nome"}" tem fórmula. O valor calculado foi ignorado.`,
    );
    return "";
  }
  if (value instanceof Date) return textOfDate(value);
  if (typeof value === "number") return textOfNumber(value);
  if (typeof value === "boolean") return value ? "sim" : "não";
  if (typeof value === "object" && value && "richText" in value) {
    const parts = (value as { richText?: { text?: string }[] }).richText ?? [];
    return parts
      .map((part) => part.text ?? "")
      .join("")
      .trim();
  }
  if (typeof value === "object" && value && "text" in value) {
    return String((value as { text?: unknown }).text ?? "").trim();
  }
  const text = String(value).trim();
  if (text.startsWith("=")) {
    warnings.push(
      `A coluna "${header || "sem nome"}" tem fórmula. O valor calculado foi ignorado.`,
    );
    return "";
  }
  return text;
}

function trimSheet(rows: string[][], warnings: string[]) {
  const width = Math.min(
    MAX_IMPORT_COLUMNS,
    rows.reduce((max, row) => Math.max(max, row.length), 0),
  );
  if (rows.some((row) => row.length > MAX_IMPORT_COLUMNS)) {
    warnings.push(`Há colunas além do limite de ${MAX_IMPORT_COLUMNS}. Elas foram ignoradas.`);
  }
  const body = rows.slice(0, MAX_IMPORT_ROWS + 1).map((row) => row.slice(0, width));
  if (rows.length > MAX_IMPORT_ROWS + 1) {
    warnings.push(`A aba passou de ${MAX_IMPORT_ROWS} linhas. O restante foi ignorado.`);
  }
  return body;
}

async function readXlsx(bytes: Buffer): Promise<ParsedSheet[]> {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  try {
    const prepared = await prepareXlsxForExcelJS(bytes);
    await workbook.xlsx.load(prepared as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch (error) {
    logger.error("import.xlsx_read_failed", {
      name: error instanceof Error ? error.name : "unknown",
      message: error instanceof Error ? error.message : "unknown",
    });
    throw new ValidationError("Não foi possível ler o Excel. O arquivo pode estar corrompido.");
  }
  const sheets: ParsedSheet[] = [];
  workbook.eachSheet((sheet) => {
    if (sheets.length >= MAX_IMPORT_SHEETS) return;
    const warnings: string[] = [];
    const rows: string[][] = [];
    const warned = new Set<number>();
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rows.length > MAX_IMPORT_ROWS) return;
      const cells: string[] = [];
      for (let column = 1; column <= Math.min(row.cellCount, MAX_IMPORT_COLUMNS); column += 1) {
        const cell = row.getCell(column);
        const before = warnings.length;
        const header = rows[0]?.[column - 1] ?? "";
        cells.push(cellText(cell.value, warnings, header));
        if (warnings.length > before && warned.has(column)) warnings.pop();
        if (warnings.length > before) warned.add(column);
      }
      if (rowNumber === 1 || cells.some((value) => value)) rows.push(cells);
    });
    if (rows.length > 1)
      sheets.push({ name: sheet.name.slice(0, 80), rows: trimSheet(rows, warnings), warnings });
  });
  if (workbook.worksheets.length > MAX_IMPORT_SHEETS) {
    throw new ValidationError(`A planilha tem mais de ${MAX_IMPORT_SHEETS} abas com dados.`);
  }
  return sheets;
}

function readCsv(bytes: Buffer, name: string): ParsedSheet[] {
  const sample = bytes.subarray(0, 8000);
  if (sample.includes(0)) {
    throw new ValidationError("O CSV contém dados binários. Envie um arquivo de texto.");
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new ValidationError("O CSV precisa estar em UTF-8.");
  }
  const warnings: string[] = [];
  const rows = trimSheet(parseCsv(text), warnings);
  if (rows.length < 2) return [];
  return [
    {
      name:
        fileNameOf(name)
          .replace(/\.[^.]+$/, "")
          .slice(0, 80) || "Planilha",
      rows,
      warnings,
    },
  ];
}

export async function readImportFile(fileName: string, bytes: Buffer) {
  if (bytes.length === 0) throw new ValidationError("O arquivo está vazio.");
  if (bytes.length > MAX_IMPORT_BYTES) {
    throw new ValidationError("O arquivo passa de 1 MB. Divida a planilha e importe em partes.");
  }
  const name = fileNameOf(fileName);
  const extension = extensionOf(name);
  if (extension === "xls" || startsWith(bytes, XLS)) {
    throw new ValidationError(
      "Arquivos .xls não são aceitos. Salve a planilha como .xlsx ou .csv e envie de novo.",
    );
  }
  if (bytes.includes(Buffer.from("vbaProject.bin"))) {
    throw new ValidationError("A planilha contém macros. Envie uma cópia sem macros.");
  }
  let sheets: ParsedSheet[];
  if (extension === "csv") sheets = readCsv(bytes, name);
  else if (extension === "xlsx" && startsWith(bytes, XLSX)) sheets = await readXlsx(bytes);
  else {
    throw new ValidationError("Envie um arquivo .xlsx ou .csv.");
  }
  if (sheets.length === 0) throw new ValidationError("A planilha não tem linhas para importar.");
  return {
    fileName: name,
    contentHash: createHash("sha256").update(bytes).digest("hex"),
    sheets,
  };
}
