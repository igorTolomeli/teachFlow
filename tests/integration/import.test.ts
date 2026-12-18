import { describe, expect, it } from "vitest";

import { prisma } from "@/lib/database/prisma";
import { listChargesByStudent } from "@/modules/financial/financial.service";
import { analyzeSpreadsheet, executeImport, previewImport } from "@/modules/import/import.service";
import { buildOfficialTemplate } from "@/modules/import/import.template";
import type { ImportEntity } from "@/modules/import/import.schemas";
import { listStudents } from "@/modules/students/student.service";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import { createCatalog, createTenant, expectDomainError } from "./fixtures";

async function previewOf(context: OrganizationContext, fileName: string, bytes: Buffer) {
  const analysis = await analyzeSpreadsheet(context, fileName, bytes);
  const preview = await previewImport(context, {
    sheets: analysis.sheets.map((sheet) => ({
      name: sheet.name,
      entity: sheet.entity,
      columns: sheet.columns.map((column) => ({ header: column.header, field: column.field })),
      rows: sheet.rows,
    })),
  });
  return { analysis, preview };
}

async function confirm(
  context: OrganizationContext,
  fileName: string,
  bytes: Buffer,
  categories: ImportEntity[],
  financialConfirmed = false,
  mutate?: (rows: Awaited<ReturnType<typeof previewOf>>["preview"]["rows"]) => void,
) {
  const { analysis, preview } = await previewOf(context, fileName, bytes);
  mutate?.(preview.rows);
  return executeImport(context, {
    fileName: analysis.fileName,
    contentHash: analysis.contentHash,
    categories,
    financialConfirmed,
    rows: preview.rows.map((row) => ({
      sheet: row.sheet,
      index: row.index,
      entity: row.entity,
      action: row.action,
      linkToId: row.linkToId,
      values: row.values,
    })),
  });
}

async function workbookOf(sheets: Record<string, string[][]>) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) {
    const sheet = workbook.addWorksheet(name);
    for (const row of rows) sheet.addRow(row);
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe("spreadsheet import", () => {
  it("imports students from CSV with alternate headers and does not duplicate a second run", async () => {
    const context = await createTenant("Import CSV");
    const csv = Buffer.from("Cliente;WhatsApp\nAna Souza;(21) 98888-1001\n", "utf8");
    const first = await confirm(context, "alunos.csv", csv, ["STUDENT"]);
    expect(first.completed).toBe(true);
    if (!first.completed) return;
    expect(first.report.imported).toBe(1);

    const second = await confirm(context, "alunos.csv", csv, ["STUDENT"]);
    expect(second.completed).toBe(true);
    if (!second.completed) return;
    expect(second.report.linked).toBe(1);
    expect(second.report.imported).toBe(0);

    const students = await listStudents(context, {});
    expect(students.students).toHaveLength(1);
    expect(students.students[0]?.phone).toBe("+5521988881001");
  });

  it("imports related xlsx sheets, money, dates and an explicit payment", async () => {
    const context = await createTenant("Import XLSX");
    const bytes = await workbookOf({
      Modalidades: [["Nome"], ["Beach Tennis"]],
      Serviços: [
        ["Nome", "Modalidade", "Formato", "Duração (min)", "Capacidade", "Preço"],
        ["Aula coletiva", "Beach Tennis", "coletivo", "60", "6", "1.500,00"],
      ],
      Turmas: [
        ["Nome", "Serviço", "Local", "Início", "Dia", "Horário"],
        ["Turma Manhã", "Aula coletiva", "Quadra Central", "10/03/2026", "terça", "08:00"],
      ],
      Alunos: [
        ["Nome completo", "Celular"],
        ["Bruno Lima", "21977771002"],
      ],
      Matrículas: [
        ["Aluno", "Telefone", "Turma"],
        ["Bruno Lima", "21977771002", "Turma Manhã"],
      ],
      Cobranças: [
        ["Código", "Aluno", "Telefone", "Descrição", "Valor", "Vencimento"],
        ["C1", "Bruno Lima", "21977771002", "Mensalidade março", "150,00", "10/03/2026"],
      ],
      Pagamentos: [
        ["Cobrança", "Telefone", "Valor", "Data", "Forma", "Confirmação"],
        ["C1", "21977771002", "50,00", "05/03/2026", "Pix", "sim"],
      ],
    });

    await expectDomainError(
      confirm(context, "operacao.xlsx", bytes, [
        "MODALITY",
        "SERVICE",
        "CLASS",
        "STUDENT",
        "ENROLLMENT",
        "CHARGE",
        "PAYMENT",
      ]),
      "VALIDATION_ERROR",
    );

    const result = await confirm(
      context,
      "operacao.xlsx",
      bytes,
      ["MODALITY", "SERVICE", "CLASS", "STUDENT", "ENROLLMENT", "CHARGE", "PAYMENT"],
      true,
    );
    expect(result.completed).toBe(true);
    if (!result.completed) return;
    expect(result.report.imported).toBe(7);
    expect(result.report.failed).toBe(0);

    const students = await listStudents(context, {});
    const charges = await listChargesByStudent(context, students.students[0]!.id);
    expect(charges.charges[0]?.amountCents).toBe(15_000);
    expect(charges.charges[0]?.remainingCents).toBe(10_000);
  });

  it("skips invalid rows, rejects overpay and unconfirmed payments, and recognizes the official template", async () => {
    const context = await createTenant("Import parcial");
    await createCatalog(context);
    const csv = Buffer.from("Nome,Telefone\nCarla Dias,21966661003\nSem Telefone,123\n", "utf8");
    const partial = await confirm(context, "alunos.csv", csv, ["STUDENT"], false, (rows) => {
      for (const row of rows) {
        if (row.issues.some((issue) => issue.level === "error")) row.action = "skip";
      }
    });
    expect(partial.completed).toBe(true);
    if (!partial.completed) return;
    expect(partial.report.imported).toBe(1);
    expect(partial.report.failed).toBe(1);

    const student = (await listStudents(context, {})).students[0]!;
    const chargeCsv = Buffer.from(
      `Aluno,Telefone,Descrição,Valor,Vencimento\n${student.name},${student.phone},Mensalidade,100.00,20/03/2026\n`,
      "utf8",
    );
    const charged = await confirm(context, "cobrancas.csv", chargeCsv, ["CHARGE"], true);
    expect(charged.completed).toBe(true);

    const pending = Buffer.from(
      `Cobrança,Telefone,Valor,Data,Forma,Confirmação\nMensalidade,${student.phone},40.00,06/03/2026,Pix,\n`,
      "utf8",
    );
    const blocked = await confirm(context, "pagamentos.csv", pending, ["PAYMENT"], true);
    expect(blocked.completed).toBe(true);
    if (!blocked.completed) return;
    expect(blocked.report.failed).toBe(1);
    expect(blocked.report.imported).toBe(0);

    const overpay = Buffer.from(
      `Cobrança,Telefone,Valor,Data,Forma,Confirmação\nMensalidade,${student.phone},150.00,06/03/2026,Pix,sim\n`,
      "utf8",
    );
    const over = await confirm(context, "pagamentos.csv", overpay, ["PAYMENT"], true);
    expect(over.completed).toBe(true);
    if (!over.completed) return;
    expect(over.report.failed).toBe(1);
    expect(over.report.imported).toBe(0);

    const template = await buildOfficialTemplate();
    const analysis = await analyzeSpreadsheet(context, "teachflow-modelo.xlsx", template);
    expect(analysis.sheets.map((sheet) => sheet.entity)).toEqual([
      "STUDENT",
      "MODALITY",
      "SERVICE",
      "CLASS",
      "ENROLLMENT",
      "CHARGE",
      "PAYMENT",
    ]);
  });

  it("rolls back when a later row fails and keeps organizations isolated", async () => {
    const owner = await createTenant("Import dono");
    const other = await createTenant("Import outra");
    const catalog = await createCatalog(owner);
    const bytes = await workbookOf({
      Turmas: [
        ["Nome", "Serviço", "Local", "Capacidade", "Início", "Dia", "Horário"],
        [
          "Turma Única",
          catalog.individual.name,
          catalog.location.name,
          "1",
          "10/03/2026",
          "segunda",
          "09:00",
        ],
      ],
      Alunos: [
        ["Nome", "Telefone"],
        ["Dora Reis", "21955551004"],
        ["Eva Reis", "21955551005"],
      ],
      Matrículas: [
        ["Aluno", "Telefone", "Turma"],
        ["Dora Reis", "21955551004", "Turma Única"],
        ["Eva Reis", "21955551005", "Turma Única"],
      ],
    });

    await expect(
      confirm(owner, "lotada.xlsx", bytes, ["CLASS", "STUDENT", "ENROLLMENT"]),
    ).rejects.toThrow(/vagas|lotada/i);
    expect((await listStudents(owner, {})).students).toHaveLength(0);
    expect(
      await prisma.importBatch.count({
        where: { organizationId: owner.organization.id, status: "FAILED" },
      }),
    ).toBe(1);

    const csv = Buffer.from("Nome,Telefone\nDora Reis,21955551004\n", "utf8");
    const imported = await confirm(owner, "alunos.csv", csv, ["STUDENT"]);
    expect(imported.completed).toBe(true);
    const ownerStudent = (await listStudents(owner, {})).students[0]!;

    const foreign = await previewOf(other, "alunos.csv", csv);
    expect(foreign.preview.rows[0]?.action).toBe("create");

    const stolen = await executeImport(other, {
      fileName: "alunos.csv",
      contentHash: foreign.analysis.contentHash,
      categories: ["STUDENT"],
      financialConfirmed: false,
      rows: foreign.preview.rows.map((row) => ({
        sheet: row.sheet,
        index: row.index,
        entity: row.entity,
        action: "link",
        linkToId: ownerStudent.id,
        values: row.values,
      })),
    });
    expect(stolen.completed).toBe(false);
    expect((await listStudents(other, {})).students).toHaveLength(0);
  });
});
