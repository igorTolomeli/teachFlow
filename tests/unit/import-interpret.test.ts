import { createRequire } from "node:module";

import { describe, expect, it } from "vitest";

import {
  isAffirmative,
  parseClock,
  parseCsv,
  parseImportDate,
  parseImportMoney,
  parseWeekdays,
  recordsFromSheet,
  suggestColumns,
  suggestSheet,
} from "@/modules/import/import.interpret";
import { resolveExcelJS } from "@/modules/import/exceljs";
import { readImportFile } from "@/modules/import/import.parse";
import { buildOfficialTemplate } from "@/modules/import/import.template";
import { confirmInputSchema } from "@/modules/import/import.schemas";
import { planDrafts, type ImportCatalog } from "@/modules/import/import.plan";
import { normalizePhone } from "@/modules/students/phone";

describe("import interpretation", () => {
  it("maps common Portuguese headers to student fields", () => {
    const columns = suggestColumns("STUDENT", ["Nome completo", "WhatsApp", "E-mail", "Cliente"]);
    expect(columns.map((column) => column.field)).toEqual(["name", "phone", "email", "name"]);
    expect(columns[0]?.confidence).toBe("alta");
  });

  it("maps the example workbook reference headers", () => {
    expect(suggestColumns("STUDENT", ["aluno_ref", "nome"]).map((column) => column.field)).toEqual([
      "externalId",
      "name",
    ]);
    expect(
      suggestColumns("ENROLLMENT", ["matricula_ref", "aluno_ref", "turma_ref"]).map(
        (column) => column.field,
      ),
    ).toEqual(["externalId", "student", "className"]);
    expect(
      suggestColumns("CHARGE", ["valor_reais", "servico_ref"]).map((column) => column.field),
    ).toEqual(["amount", "service"]);
  });

  it("recognizes sheet names and ignores instructions", () => {
    expect(suggestSheet("Alunos", ["Nome"]).entity).toBe("STUDENT");
    expect(suggestSheet("Mensalidades", ["Valor"]).entity).toBe("CHARGE");
    expect(suggestSheet("Instruções", ["Como usar"]).ignored).toBe(true);
  });

  it("reads CSV with semicolon, quotes and BOM", () => {
    const rows = parseCsv('\uFEFFNome;Telefone\n"Ana; Souza";21988887777\n');
    expect(rows).toEqual([
      ["Nome", "Telefone"],
      ["Ana; Souza", "21988887777"],
    ]);
  });

  it("parses Brazilian and ISO dates, clocks, weekdays and money", () => {
    expect(parseImportDate("10/05/2012")).toBe("2012-05-10");
    expect(parseImportDate("2012-05-10")).toBe("2012-05-10");
    expect(parseImportDate("31/02/2012")).toBeNull();
    expect(parseClock("18h30")).toBe("18:30");
    expect(parseClock("18:00")).toBe("18:00");
    expect(parseWeekdays("segunda, quarta")).toEqual([1, 3]);
    expect(parseWeekdays("7")).toEqual([0]);
    expect(parseImportMoney("1.500,00")).toBe(150_000);
    expect(parseImportMoney("1500.50")).toBe(150_050);
    expect(parseImportMoney("R$ 80,00")).toBe(8_000);
  });

  it("treats phone variants as the same student identity", () => {
    expect(normalizePhone("(21) 98888-7777")).toBe(normalizePhone("21988887777"));
    expect(normalizePhone("+55 21 98888-7777")).toBe(normalizePhone("21 98888-7777"));
  });

  it("requires an explicit payment confirmation", () => {
    expect(isAffirmative("sim")).toBe(true);
    expect(isAffirmative("")).toBe(false);
    expect(isAffirmative("pendente")).toBe(false);
  });

  it("builds records from the mapped columns only", () => {
    const records = recordsFromSheet(
      "STUDENT",
      [
        { header: "Cliente", field: "name" },
        { header: "Zap", field: "phone" },
        { header: "Ignorada", field: null },
      ],
      [["Ana", "21988887777", "x"]],
    );
    expect(records).toEqual([{ name: "Ana", phone: "21988887777" }]);
  });

  it("accepts a partial value map on confirmation", () => {
    const parsed = confirmInputSchema.safeParse({
      fileName: "alunos.csv",
      contentHash: "a".repeat(64),
      categories: ["STUDENT"],
      financialConfirmed: false,
      rows: [
        {
          sheet: "Alunos",
          index: 0,
          entity: "STUDENT",
          action: "create",
          linkToId: null,
          values: { name: "Ana", phone: "21988887777" },
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});

describe("import file reading", () => {
  it("reads a CSV and rejects xls, macros and binary content", async () => {
    const csv = await readImportFile(
      "alunos.csv",
      Buffer.from("Nome,Telefone\nAna,21988887777\n", "utf8"),
    );
    expect(csv.sheets[0]?.rows).toHaveLength(2);

    await expect(
      readImportFile("antiga.xls", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0x00])),
    ).rejects.toThrow(/xlsx ou .csv/);
    await expect(
      readImportFile("macro.xlsx", Buffer.from("PK\u0003\u0004vbaProject.bin")),
    ).rejects.toThrow(/macros/);
    await expect(readImportFile("dados.csv", Buffer.from([0x00, 0x01, 0x02]))).rejects.toThrow(
      /binários/,
    );
    await expect(readImportFile("dados.txt", Buffer.from("Nome\nAna\n"))).rejects.toThrow(
      /xlsx ou .csv/,
    );
  });

  it("resolves ExcelJS when Node ESM puts the export on default", async () => {
    const loaded = await import("exceljs");
    const ExcelJS = resolveExcelJS(loaded);
    expect(typeof ExcelJS.Workbook).toBe("function");
    const fromDefault = resolveExcelJS({ default: { Workbook: ExcelJS.Workbook } });
    expect(typeof fromDefault.Workbook).toBe("function");
  });

  it("reads the official TeachFlow template", async () => {
    const template = await buildOfficialTemplate();
    const parsed = await readImportFile("teachflow-modelo.xlsx", template);
    expect(parsed.sheets.map((sheet) => sheet.name)).toEqual([
      "Instruções",
      "Alunos",
      "Modalidades",
      "Serviços",
      "Turmas",
      "Matrículas",
      "Cobranças",
      "Pagamentos",
    ]);
    expect(parsed.sheets[1]?.rows[0]).toEqual([
      "Código",
      "Nome",
      "Telefone",
      "E-mail",
      "Nascimento",
      "Observações",
      "Turma",
    ]);
    expect(parsed.sheets[1]?.rows[1]?.[1]).toBe("Ana Souza");
    expect(parsed.sheets[1]?.rows[1]?.[4]).toBe("10/05/2012");
  });

  it("reads a simple xlsx and a workbook with several sheets", async () => {
    const ExcelJS = resolveExcelJS(await import("exceljs"));
    const simple = new ExcelJS.Workbook();
    const alunos = simple.addWorksheet("Alunos");
    alunos.addRow(["Nome", "Telefone"]);
    alunos.addRow(["Ana", "21988887777"]);
    const simpleParsed = await readImportFile(
      "alunos.xlsx",
      Buffer.from(await simple.xlsx.writeBuffer()),
    );
    expect(simpleParsed.sheets).toHaveLength(1);
    expect(simpleParsed.sheets[0]?.rows[1]).toEqual(["Ana", "21988887777"]);

    const multi = new ExcelJS.Workbook();
    multi.addWorksheet("Alunos").addRows([
      ["Nome", "Telefone"],
      ["Bia", "21988887778"],
    ]);
    multi.addWorksheet("Turmas").addRows([
      ["Nome", "Capacidade"],
      ["Sub-12", "8"],
    ]);
    const multiParsed = await readImportFile(
      "varias.xlsx",
      Buffer.from(await multi.xlsx.writeBuffer()),
    );
    expect(multiParsed.sheets.map((sheet) => sheet.name)).toEqual(["Alunos", "Turmas"]);
    expect(multiParsed.sheets[1]?.rows[1]).toEqual(["Sub-12", "8"]);
  });

  it("keeps empty cells and formatted values", async () => {
    const ExcelJS = resolveExcelJS(await import("exceljs"));
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Alunos");
    sheet.addRow(["Nome", "Telefone", "Nascimento", "Valor"]);
    sheet.addRow(["Ana", "", new Date(Date.UTC(2012, 4, 10)), 150.5]);
    sheet.getCell("C2").numFmt = "dd/mm/yyyy";
    sheet.getCell("D2").numFmt = "0.00";
    const parsed = await readImportFile(
      "formatada.xlsx",
      Buffer.from(await workbook.xlsx.writeBuffer()),
    );
    expect(parsed.sheets[0]?.rows[1]).toEqual(["Ana", "", "2012-05-10", "150,50"]);
  });

  it("rejects a corrupt xlsx and an unsupported format", async () => {
    await expect(
      readImportFile("quebrado.xlsx", Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01])),
    ).rejects.toThrow(/corrompido/);
    await expect(readImportFile("dados.txt", Buffer.from("Nome\nAna\n"))).rejects.toThrow(
      /xlsx ou .csv/,
    );
  });

  it("reads a workbook whose comments and table targets ExcelJS cannot reconcile", async () => {
    const ExcelJS = resolveExcelJS(await import("exceljs"));
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Alunos");
    sheet.addTable({
      name: "TabelaAlunos",
      ref: "A1:B2",
      headerRow: true,
      columns: [{ name: "Nome" }, { name: "Telefone" }],
      rows: [["Ana", "21988887777"]],
    });
    sheet.getCell("A1").note = "nota";
    const original = Buffer.from(await workbook.xlsx.writeBuffer());
    const require = createRequire(import.meta.url);
    const JSZip = createRequire(require.resolve("exceljs"))("jszip") as {
      loadAsync(data: Buffer): Promise<{
        files: Record<string, unknown>;
        file(name: string): {
          async(type: "string"): Promise<string>;
          async(type: "nodebuffer"): Promise<Buffer>;
        } | null;
        file(name: string, data: string | Buffer): unknown;
        remove(name: string): unknown;
        generateAsync(options: { type: "nodebuffer" }): Promise<Buffer>;
      }>;
    };
    const zip = await JSZip.loadAsync(original);
    const commentName = Object.keys(zip.files).find((name) => /^xl\/comments\d+\.xml$/.test(name));
    const drawingName = Object.keys(zip.files).find((name) =>
      /^xl\/drawings\/vmlDrawing\d+\.vml$/.test(name),
    );
    expect(commentName).toBeTruthy();
    expect(drawingName).toBeTruthy();
    zip.file("xl/comments/comment1.xml", await zip.file(commentName ?? "")!.async("nodebuffer"));
    zip.remove(commentName ?? "");
    zip.file(
      "xl/drawings/commentsDrawing1.vml",
      await zip.file(drawingName ?? "")!.async("nodebuffer"),
    );
    zip.remove(drawingName ?? "");
    const relName = Object.keys(zip.files).find(
      (name) => name.startsWith("xl/worksheets/_rels/") && name.endsWith(".rels"),
    );
    expect(relName).toBeTruthy();
    const relEntry = zip.file(relName ?? "");
    expect(relEntry).toBeTruthy();
    const rels = await relEntry!.async("string");
    zip.file(
      relName ?? "",
      rels
        .replace(/Target="\.\.\/tables\//g, 'Target="/xl/tables/')
        .replace(/Target="[^"]*comments[^"]*"/g, 'Target="/xl/comments/comment1.xml"')
        .replace(/Target="[^"]*vmlDrawing[^"]*"/g, 'Target="/xl/drawings/commentsDrawing1.vml"'),
    );
    const broken = Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
    const raw = new ExcelJS.Workbook();
    await expect(
      raw.xlsx.load(broken as unknown as Parameters<typeof raw.xlsx.load>[0]),
    ).rejects.toThrow(/comments/);

    const parsed = await readImportFile("exemplo.xlsx", broken);
    expect(parsed.sheets[0]?.rows[0]).toEqual(["Nome", "Telefone"]);
    expect(parsed.sheets[0]?.rows[1]).toEqual(["Ana", "21988887777"]);

    const { prepareXlsxForExcelJS } = await import("@/modules/import/import.xlsx");
    const prepared = await prepareXlsxForExcelJS(broken);
    const restored = new ExcelJS.Workbook();
    await restored.xlsx.load(prepared as unknown as Parameters<typeof restored.xlsx.load>[0]);
    expect(restored.getWorksheet("Alunos")?.getCell("A1").note).toBe("nota");
  });

  it("ignores formula cells in xlsx", async () => {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Alunos");
    sheet.addRow(["Nome", "Telefone"]);
    sheet.addRow(["Ana", { formula: "1+1", result: 2 }]);
    const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
    const parsed = await readImportFile("alunos.xlsx", bytes);
    expect(parsed.sheets[0]?.rows[1]?.[1]).toBe("");
    expect(parsed.sheets[0]?.warnings.join(" ")).toMatch(/fórmula/);
  });
});

function emptyCatalog(): ImportCatalog {
  return {
    studentsByPhone: new Map(),
    studentsByName: new Map(),
    studentsByExternalId: new Map(),
    modalitiesByName: new Map(),
    servicesByKey: new Map(),
    servicesByExternalId: new Map(),
    classesByName: new Map(),
    classesByExternalId: new Map(),
    locationsByName: new Map([["arena praia", { id: "loc-1", name: "Arena Praia" }]]),
    teachersByName: new Map([["igor", [{ membershipId: "mem-1", name: "Igor" }]]]),
    enrollments: new Map(),
    chargesByKey: new Map(),
    chargesByCode: new Map(),
    importKeys: new Map(),
    currentTeacherName: "Igor",
    singleLocationName: "Arena Praia",
  };
}

describe("import planning by reference", () => {
  it("links enrollment and charge through the codes of the same file", () => {
    const catalog = emptyCatalog();
    const planned = planDrafts(
      [
        {
          sheet: "Modalidades",
          index: 0,
          entity: "MODALITY",
          values: { externalId: "MOD-001", name: "Futevôlei" },
        },
        {
          sheet: "Servicos",
          index: 0,
          entity: "SERVICE",
          values: {
            externalId: "SER-001",
            name: "Aula em turma",
            modality: "Futevôlei",
            format: "COLETIVA",
            durationMinutes: "60",
            price: "50",
          },
        },
        {
          sheet: "Turmas",
          index: 0,
          entity: "CLASS",
          values: {
            externalId: "TUR-001",
            name: "Futevôlei Manhã",
            modality: "Futevôlei",
            service: "Aula em turma",
            location: "Arena Praia",
            weekday: "SEGUNDA",
            startTime: "08:00",
            capacity: "8",
          },
        },
        {
          sheet: "Alunos",
          index: 0,
          entity: "STUDENT",
          values: {
            externalId: "ALU-001",
            name: "João da Silva",
            phone: "+5548999990001",
          },
        },
        {
          sheet: "Matriculas",
          index: 0,
          entity: "ENROLLMENT",
          values: {
            externalId: "MAT-001",
            student: "ALU-001",
            className: "TUR-001",
            startDate: "2026-12-01",
          },
        },
        {
          sheet: "Cobrancas",
          index: 0,
          entity: "CHARGE",
          values: {
            externalId: "COB-001",
            student: "ALU-001",
            description: "Mensalidade exemplo",
            amount: "200",
            dueDate: "2027-01-10",
            service: "SER-001",
            className: "TUR-001",
          },
        },
      ],
      catalog,
    );
    expect(planned.filter((row) => row.issues.some((issue) => issue.level === "error"))).toEqual(
      [],
    );
    expect(planned.find((row) => row.entity === "ENROLLMENT")?.action).toBe("create");
    expect(planned.find((row) => row.entity === "CHARGE")?.action).toBe("create");
  });
});
