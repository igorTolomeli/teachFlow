"use client";

import { FileSpreadsheetIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  IMPORT_ACTION_LABELS,
  IMPORT_ENTITY_LABELS,
  IMPORT_FIELD_LABELS,
} from "@/modules/import/import.labels";
import { IMPORT_ENTITIES, IMPORT_FIELDS, type ImportEntity } from "@/modules/import/import.schemas";

import { analyzeImportAction, executeImportAction, previewImportAction } from "./actions";

type Analysis = Extract<Awaited<ReturnType<typeof analyzeImportAction>>, { ok: true }>["analysis"];
type Sheet = Analysis["sheets"][number];
type Preview = Extract<Awaited<ReturnType<typeof previewImportAction>>, { ok: true }>["preview"];
type Planned = Preview["rows"][number];
type Report = Extract<
  Extract<Awaited<ReturnType<typeof executeImportAction>>, { ok: true }>["result"],
  { completed: true }
>["report"];

function downloadReport(report: Report) {
  const lines = [
    "resultado,resumo,mensagem",
    `importados,${report.imported},`,
    `associados,${report.linked},`,
    `ignorados,${report.skipped},`,
    ...report.failures.map(
      (failure) =>
        `erro,"${failure.summary.replaceAll('"', '""')}","${failure.message.replaceAll('"', '""')}"`,
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "teachflow-importacao.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function ImportWizard() {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [categories, setCategories] = useState<ImportEntity[]>([]);
  const [financialConfirmed, setFinancialConfirmed] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!preview) return;
    const section = previewRef.current;
    if (!section) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    section.focus({ preventScroll: true });
  }, [preview]);

  function clearFile() {
    setFile(null);
    setAnalysis(null);
    setSheets([]);
    setPreview(null);
    setReport(null);
    setMessage(null);
    setFinancialConfirmed(false);
  }

  async function readFile(selected: File) {
    setBusy(true);
    setMessage(null);
    setReport(null);
    setPreview(null);
    setAnalysis(null);
    const formData = new FormData();
    formData.set("arquivo", selected);
    const result = await analyzeImportAction(formData);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setAnalysis(result.analysis);
    setSheets(result.analysis.sheets);
    setCategories(
      IMPORT_ENTITIES.filter((entity) =>
        result.analysis.sheets.some((sheet) => sheet.entity === entity),
      ),
    );
  }

  function formatSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`;
  }

  async function buildPreview() {
    if (!analysis) return;
    setBusy(true);
    setMessage(null);
    const result = await previewImportAction({
      sheets: sheets.map((sheet) => ({
        name: sheet.name,
        entity: sheet.entity,
        columns: sheet.columns.map((column) => ({ header: column.header, field: column.field })),
        rows: sheet.rows,
      })),
    });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setPreview(result.preview);
    const present = new Set(result.preview.rows.map((row) => row.entity));
    setCategories(IMPORT_ENTITIES.filter((entity) => present.has(entity)));
  }

  function updateRow(target: Planned, patch: Partial<Planned>) {
    setPreview((current) =>
      current
        ? {
            rows: current.rows.map((row) =>
              row.sheet === target.sheet &&
              row.index === target.index &&
              row.entity === target.entity
                ? { ...row, ...patch }
                : row,
            ),
          }
        : current,
    );
  }

  async function confirmImport() {
    if (!analysis || !preview) return;
    setBusy(true);
    setMessage(null);
    const result = await executeImportAction({
      fileName: analysis.fileName,
      contentHash: analysis.contentHash,
      categories,
      financialConfirmed,
      rows: preview.rows.map((row) => ({
        sheet: row.sheet,
        index: row.index,
        entity: row.entity,
        action: categories.includes(row.entity) ? row.action : "skip",
        linkToId: row.linkToId,
        values: row.values,
      })),
    });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    if (!result.result.completed) {
      setPreview({ rows: result.result.rows });
      setMessage(result.result.message);
      return;
    }
    setReport(result.result.report);
    setPreview(null);
  }

  return (
    <div className="flex flex-col gap-4">
      {message && (
        <p className="text-caption text-danger" role="alert">
          {message}
        </p>
      )}

      {!report && (
        <Card>
          <CardHeader>
            <CardTitle>Arquivo</CardTitle>
            <CardDescription>
              Aceitamos .xlsx e .csv de até 1 MB. Arquivos .xls precisam ser salvos como .xlsx. A
              leitura não grava nada.
            </CardDescription>
          </CardHeader>
          <div
            className="flex flex-col items-center rounded-lg border border-dashed border-border px-4 py-8 text-center"
            onDragOver={(event) => {
              event.preventDefault();
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (busy) return;
              const dropped = event.dataTransfer.files[0];
              if (!dropped) return;
              setFile(dropped);
              void readFile(dropped);
            }}
          >
            <FileSpreadsheetIcon className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 font-bold">Arraste a planilha ou selecione o arquivo</p>
            <p className="mt-1 text-caption text-muted-foreground">
              Arquivos .xlsx ou .csv, até 1 MB
            </p>
            <input
              id="arquivo"
              name="arquivo"
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                const selected = event.target.files?.[0];
                event.target.value = "";
                if (!selected) return;
                setFile(selected);
                void readFile(selected);
              }}
            />
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                disabled={busy}
                onClick={() => document.getElementById("arquivo")?.click()}
              >
                {file ? "Substituir arquivo" : "Selecionar arquivo"}
              </Button>
              {file && (
                <Button type="button" variant="outline" disabled={busy} onClick={clearFile}>
                  Remover arquivo
                </Button>
              )}
            </div>
            {file && (
              <p className="mt-3 max-w-full text-caption break-all text-muted-foreground">
                {file.name} · {formatSize(file.size)}
              </p>
            )}
            <p className="mt-2 text-caption" aria-live="polite">
              {busy
                ? "Lendo a planilha…"
                : message
                  ? message
                  : analysis
                    ? "Arquivo lido. Confira o mapeamento antes de continuar."
                    : "Nenhum arquivo selecionado."}
            </p>
          </div>
        </Card>
      )}

      {analysis && !report && (
        <Card>
          <CardHeader>
            <CardTitle>Mapeamento</CardTitle>
            <CardDescription>
              {analysis.aiUsed
                ? "Algumas colunas foram sugeridas pela interpretação inteligente. Confira antes de continuar."
                : analysis.aiFallback
                  ? "A interpretação inteligente não respondeu. As colunas foram reconhecidas por nomes comuns; ajuste o que estiver errado."
                  : "As colunas foram reconhecidas por nomes comuns. Ajuste o que estiver errado."}
            </CardDescription>
            {analysis.notes.map((note) => (
              <p key={note} className="text-caption text-warning">
                {note}
              </p>
            ))}
          </CardHeader>
          <div className="flex flex-col gap-4">
            {sheets.map((sheet, sheetIndex) => (
              <div key={sheet.name} className="rounded-lg border border-border p-3">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{sheet.name}</p>
                    <p className="text-caption text-muted-foreground">{sheet.rows.length} linhas</p>
                  </div>
                  <label className="sm:w-56">
                    <span className="mb-1 block text-caption text-muted-foreground">
                      Esta aba é
                    </span>
                    <NativeSelect
                      value={sheet.entity ?? ""}
                      onChange={(event) => {
                        const entity = event.target.value as ImportEntity | "";
                        setSheets((current) =>
                          current.map((item, index) =>
                            index === sheetIndex ? { ...item, entity: entity || null } : item,
                          ),
                        );
                      }}
                    >
                      <NativeSelectOption value="">Não importar</NativeSelectOption>
                      {IMPORT_ENTITIES.map((entity) => (
                        <NativeSelectOption key={entity} value={entity}>
                          {IMPORT_ENTITY_LABELS[entity]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </label>
                </div>
                {sheet.warnings.map((warning) => (
                  <p key={warning} className="mb-2 text-caption text-warning">
                    {warning}
                  </p>
                ))}
                <div className="grid gap-2 sm:grid-cols-2">
                  {sheet.columns.map((column, columnIndex) => (
                    <label key={`${column.header}-${columnIndex}`} className="text-caption">
                      <span className="mb-1 block font-bold">
                        {column.header || "Coluna sem nome"}
                      </span>
                      <NativeSelect
                        value={column.field ?? ""}
                        onChange={(event) => {
                          const field = event.target.value;
                          setSheets((current) =>
                            current.map((item, index) =>
                              index === sheetIndex
                                ? {
                                    ...item,
                                    columns: item.columns.map((entry, entryIndex) =>
                                      entryIndex === columnIndex
                                        ? {
                                            ...entry,
                                            field: field
                                              ? (field as Sheet["columns"][number]["field"])
                                              : null,
                                          }
                                        : entry,
                                    ),
                                  }
                                : item,
                            ),
                          );
                        }}
                      >
                        <NativeSelectOption value="">Ignorar coluna</NativeSelectOption>
                        {IMPORT_FIELDS.map((field) => (
                          <NativeSelectOption key={field} value={field}>
                            {IMPORT_FIELD_LABELS[field]}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => void buildPreview()}
            >
              Ver prévia
            </Button>
          </div>
        </Card>
      )}

      {preview && !report && (
        <div ref={previewRef} id="previa" tabIndex={-1} className="scroll-mt-4 outline-none">
          <Card>
            <CardHeader>
              <CardTitle>Prévia</CardTitle>
              <CardDescription>
                Escolha o que criar, ignorar ou associar. Cobranças e pagamentos só são gravados
                depois da confirmação específica.
              </CardDescription>
            </CardHeader>
            <fieldset className="mb-4 flex flex-wrap gap-3">
              <legend className="mb-2 text-caption font-bold text-muted-foreground">
                Importar
              </legend>
              {IMPORT_ENTITIES.filter((entity) =>
                preview.rows.some((row) => row.entity === entity),
              ).map((entity) => (
                <label key={entity} className="flex items-center gap-2 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={categories.includes(entity)}
                    onChange={(event) => {
                      setCategories((current) =>
                        event.target.checked
                          ? [...current, entity]
                          : current.filter((item) => item !== entity),
                      );
                    }}
                  />
                  {IMPORT_ENTITY_LABELS[entity]}
                </label>
              ))}
            </fieldset>
            {preview.rows.length === 0 ? (
              <EmptyState
                icon={FileSpreadsheetIcon}
                title="Nenhum registro reconhecido"
                description="Ajuste o tipo da aba e o mapeamento das colunas."
              />
            ) : (
              <ul className="divide-y divide-border">
                {preview.rows.map((row) => (
                  <li
                    key={`${row.sheet}-${row.index}-${row.entity}`}
                    className="flex flex-col gap-2 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold">
                        {IMPORT_ENTITY_LABELS[row.entity]} · {row.summary}
                      </p>
                      <NativeSelect
                        className="sm:w-56"
                        value={row.action}
                        onChange={(event) =>
                          updateRow(row, { action: event.target.value as Planned["action"] })
                        }
                      >
                        {Object.entries(IMPORT_ACTION_LABELS).map(([action, label]) => (
                          <NativeSelectOption key={action} value={action}>
                            {label}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>
                    {row.linkLabel && (
                      <p className="text-caption text-muted-foreground">
                        Associar a {row.linkLabel}
                      </p>
                    )}
                    {row.issues.map((issue) => (
                      <p
                        key={issue.message}
                        className={
                          issue.level === "error"
                            ? "text-caption text-danger"
                            : "text-caption text-warning"
                        }
                      >
                        {issue.message}
                      </p>
                    ))}
                    <div className="grid gap-2 sm:grid-cols-2">
                      {Object.entries(row.values).map(([field, content]) => (
                        <label key={field} className="text-caption">
                          <span className="mb-1 block text-muted-foreground">
                            {IMPORT_FIELD_LABELS[field as keyof typeof IMPORT_FIELD_LABELS] ??
                              field}
                          </span>
                          <Input
                            value={content}
                            onChange={(event) =>
                              updateRow(row, {
                                values: { ...row.values, [field]: event.target.value },
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {(categories.includes("CHARGE") || categories.includes("PAYMENT")) && (
              <label className="mt-4 flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={financialConfirmed}
                  onChange={(event) => setFinancialConfirmed(event.target.checked)}
                />
                <span>
                  Confirmo que as cobranças e os pagamentos marcados estão explícitos na planilha e
                  que os pagamentos com confirmação sim devem ser registrados como recebidos.
                </span>
              </label>
            )}
            <Button
              type="button"
              className="mt-4"
              disabled={
                busy ||
                preview.rows.length === 0 ||
                ((categories.includes("CHARGE") || categories.includes("PAYMENT")) &&
                  !financialConfirmed)
              }
              onClick={() => void confirmImport()}
            >
              Importar agora
            </Button>
          </Card>
        </div>
      )}

      {report && (
        <Card>
          <CardHeader>
            <CardTitle>Resultado</CardTitle>
            <CardDescription>A importação foi concluída para a sua organização.</CardDescription>
          </CardHeader>
          <dl className="grid gap-2 sm:grid-cols-2">
            {[
              ["Encontrados", report.found],
              ["Importados", report.imported],
              ["Associados", report.linked],
              ["Ignorados", report.skipped],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-muted px-3 py-3">
                <dt className="text-caption font-bold text-muted-foreground">{label}</dt>
                <dd className="text-metric tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {report.failures.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2">
              {report.failures.map((failure) => (
                <li
                  key={`${failure.summary}-${failure.message}`}
                  className="text-caption text-danger"
                >
                  {failure.summary}: {failure.message}
                </li>
              ))}
            </ul>
          )}
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => downloadReport(report)}
          >
            Baixar relatório
          </Button>
        </Card>
      )}
    </div>
  );
}
