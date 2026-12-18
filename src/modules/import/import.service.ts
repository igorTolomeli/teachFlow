import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/database/prisma";
import { ValidationError } from "@/lib/errors";
import { normalizeName } from "@/lib/text";
import { parseInput } from "@/lib/validation";
import {
  createLocation,
  createModality,
  createService,
  listLocations,
  listModalities,
  listServices,
} from "@/modules/catalog/catalog.service";
import {
  createClass,
  enrollStudent,
  listActiveEnrollmentKeys,
  listClasses,
} from "@/modules/classes/class.service";
import {
  createCharge,
  listChargeMatches,
  recordPayment,
} from "@/modules/financial/financial.service";
import {
  listTeachers,
  type OrganizationContext,
} from "@/modules/organizations/organization.service";
import {
  createStudent,
  findStudentsMatchingPhones,
  listStudentsForMatching,
} from "@/modules/students/student.service";
import { normalizePhone } from "@/modules/students/phone";

import { interpretSpreadsheet, type ImportAiSuggestion } from "./import.ai";
import {
  applyAiFields,
  parseClock,
  parseImportDate,
  parsePaymentMethod,
  parseServiceFormat,
  parseWeekdays,
  recordsFromSheet,
  suggestColumns,
  suggestSheet,
} from "./import.interpret";
import {
  planDrafts,
  resolveClass,
  resolveService,
  resolveStudent,
  type ImportCatalog,
  type ImportDraft,
  type PlannedRow,
} from "./import.plan";
import { findImportKeys, insertImportBatch, insertImportKey } from "./import.repository";
import {
  confirmInputSchema,
  IMPORT_FIELDS,
  previewInputSchema,
  type ImportEntity,
  type ImportField,
} from "./import.schemas";
import { readImportFile } from "./import.parse";

const ENTITY_ORDER: ImportEntity[] = [
  "MODALITY",
  "SERVICE",
  "CLASS",
  "STUDENT",
  "ENROLLMENT",
  "CHARGE",
  "PAYMENT",
];

const IMPORT_OPTIONS = { maxWait: 5_000, timeout: 20_000 } as const;

function externalIdFromImportKey(externalKey: string) {
  const marker = ":ext:";
  const index = externalKey.indexOf(marker);
  if (index < 0) return "";
  return externalKey.slice(index + marker.length);
}

function pushCode(
  map: Map<string, { id: string; remainingCents: number; label: string }[]>,
  code: string,
  hit: { id: string; remainingCents: number; label: string },
) {
  if (!code) return;
  const list = map.get(code) ?? [];
  list.push(hit);
  map.set(code, list);
}

async function loadCatalog(
  context: OrganizationContext,
  filePhones: string[],
): Promise<ImportCatalog> {
  const organizationId = context.organization.id;
  const [
    listed,
    matchedPhones,
    modalities,
    services,
    classes,
    locations,
    teachers,
    enrollments,
    keys,
  ] = await Promise.all([
    listStudentsForMatching(context),
    findStudentsMatchingPhones(context, filePhones),
    listModalities(context),
    listServices(context),
    listClasses(context),
    listLocations(context, { status: "ACTIVE" }),
    listTeachers(context),
    listActiveEnrollmentKeys(context),
    findImportKeys(organizationId),
  ]);
  const students = [
    ...new Map([...listed, ...matchedPhones].map((student) => [student.id, student])).values(),
  ];
  const studentHits = students.map((student) => ({
    id: student.id,
    name: student.name,
    phone: student.phone,
    status: student.status,
  }));
  const studentsByPhone = new Map(studentHits.map((student) => [student.phone, student]));
  const studentsByName = new Map<string, typeof studentHits>();
  const studentsByExternalId = new Map<string, (typeof studentHits)[number]>();
  for (const student of studentHits) {
    const key = normalizeName(student.name);
    studentsByName.set(key, [...(studentsByName.get(key) ?? []), student]);
  }
  const modalitiesByName = new Map(
    modalities.map((item) => [normalizeName(item.name), { id: item.id, name: item.name }]),
  );
  const servicesByKey = new Map(
    services.map((item) => [
      `${normalizeName(item.modality.name)}|${normalizeName(item.name)}`,
      {
        id: item.id,
        name: item.name,
        modalityId: item.modalityId,
        modalityName: item.modality.name,
        format: item.format,
        durationMinutes: item.durationMinutes,
        capacity: item.capacity,
      },
    ]),
  );
  const servicesByExternalId = new Map<
    string,
    {
      id: string;
      name: string;
      modalityId: string;
      modalityName: string;
      format: "INDIVIDUAL" | "GROUP";
      durationMinutes: number;
      capacity: number;
    }
  >();
  const classesByName = new Map<string, { id: string; name: string; serviceId: string }[]>();
  const classesByExternalId = new Map<string, { id: string; name: string; serviceId: string }>();
  for (const item of classes) {
    const key = normalizeName(item.name);
    classesByName.set(key, [
      ...(classesByName.get(key) ?? []),
      { id: item.id, name: item.name, serviceId: item.serviceId },
    ]);
  }
  const charges = await listChargeMatches(
    context,
    studentHits.map((student) => student.id),
  );
  const chargesByKey = new Map<string, { id: string; remainingCents: number; label: string }[]>();
  const chargesByCode = new Map<string, { id: string; remainingCents: number; label: string }[]>();
  for (const charge of charges) {
    const student = studentHits.find((item) => item.id === charge.studentId);
    const hit = { id: charge.id, remainingCents: charge.remainingCents, label: charge.description };
    const fingerprint = `${student?.phone ?? ""}|${normalizeName(charge.description)}|${charge.dueDate}|${charge.amountCents}`;
    chargesByKey.set(fingerprint, [...(chargesByKey.get(fingerprint) ?? []), hit]);
    pushCode(chargesByCode, normalizeName(charge.description), hit);
    if (student) pushCode(chargesByCode, `phone:${student.phone}`, hit);
  }
  const importKeys = new Map(keys.map((key) => [`${key.entity}:${key.externalKey}`, key.domainId]));
  for (const key of keys) {
    const external = externalIdFromImportKey(key.externalKey);
    if (!external) continue;
    if (key.entity === "STUDENT") {
      const student = studentHits.find((item) => item.id === key.domainId);
      if (student) studentsByExternalId.set(external, student);
    }
    if (key.entity === "SERVICE") {
      const service = [...servicesByKey.values()].find((item) => item.id === key.domainId);
      if (service) servicesByExternalId.set(external, service);
    }
    if (key.entity === "CLASS") {
      const item = classes.find((entry) => entry.id === key.domainId);
      if (item)
        classesByExternalId.set(external, {
          id: item.id,
          name: item.name,
          serviceId: item.serviceId,
        });
    }
  }
  const teachersByName = new Map<string, { membershipId: string; name: string }[]>();
  for (const teacher of teachers) {
    const key = normalizeName(teacher.name);
    teachersByName.set(key, [...(teachersByName.get(key) ?? []), teacher]);
  }
  const current = teachers.find((teacher) => teacher.membershipId === context.membershipId);
  return {
    studentsByPhone,
    studentsByName,
    studentsByExternalId,
    modalitiesByName,
    servicesByKey,
    servicesByExternalId,
    classesByName,
    classesByExternalId,
    locationsByName: new Map(
      locations.map((item) => [normalizeName(item.name), { id: item.id, name: item.name }]),
    ),
    teachersByName,
    enrollments: new Map(enrollments.map((item) => [`${item.classId}:${item.studentId}`, item.id])),
    chargesByKey,
    chargesByCode,
    importKeys,
    currentTeacherName: current?.name ?? teachers[0]?.name ?? "",
    singleLocationName: locations.length === 1 ? locations[0].name : null,
  };
}

function draftsOf(
  sheets: {
    name: string;
    entity: ImportEntity | null;
    columns: { header: string; field: ImportField | null }[];
    rows: string[][];
  }[],
) {
  const drafts: ImportDraft[] = [];
  for (const sheet of sheets) {
    if (!sheet.entity) continue;
    recordsFromSheet(sheet.entity, sheet.columns, sheet.rows).forEach((values, index) => {
      drafts.push({ sheet: sheet.name, index, entity: sheet.entity!, values });
      if (sheet.entity === "STUDENT" && values.className) {
        drafts.push({
          sheet: sheet.name,
          index,
          entity: "ENROLLMENT",
          values: {
            student: values.name,
            phone: values.phone,
            className: values.className,
            externalId: values.externalId,
          },
        });
      }
    });
  }
  return drafts;
}

function phonesOf(drafts: ImportDraft[]) {
  return drafts
    .map((draft) => normalizePhone(draft.values.phone ?? ""))
    .filter((phone): phone is string => Boolean(phone));
}

export async function analyzeSpreadsheet(
  context: OrganizationContext,
  fileName: string,
  bytes: Buffer,
) {
  const parsed = await readImportFile(fileName, bytes);
  const sheets = parsed.sheets.map((sheet) => {
    const headers = sheet.rows[0] ?? [];
    const suggestion = suggestSheet(sheet.name, headers);
    const columns = suggestion.entity
      ? suggestColumns(suggestion.entity, headers)
      : headers.map((header) => ({ header, field: null, confidence: "baixa" as const }));
    return { ...sheet, suggestion, columns, headers };
  });
  const aiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
  const ai = await interpretSpreadsheet(
    sheets
      .filter((sheet) => !sheet.suggestion.ignored)
      .map((sheet) => ({
        name: sheet.name,
        headers: sheet.headers,
        samples: sheet.rows.slice(1, 3),
      })),
  );
  return {
    fileName: parsed.fileName,
    contentHash: parsed.contentHash,
    aiUsed: ai !== null,
    aiFallback: aiConfigured && ai === null,
    notes: aiNotes(ai),
    sheets: sheets
      .filter((sheet) => !sheet.suggestion.ignored)
      .map((sheet) => applyAiToSheet(sheet, ai)),
  };
}

function aiNotes(ai: ImportAiSuggestion | null) {
  if (!ai) return [] as string[];
  return [
    ...ai.ambiguities.map((item) => `${item.sheet}: ${item.header}. ${item.reason}`),
    ...ai.relationships
      .filter((item) => item.needsConfirmation)
      .map((item) => `${item.fromSheet} → ${item.toSheet}: ${item.reason}`),
  ].slice(0, 12);
}

function applyAiToSheet(
  sheet: {
    name: string;
    rows: string[][];
    warnings: string[];
    headers: string[];
    suggestion: {
      entity: ImportEntity | null;
      ignored: boolean;
      confidence: "alta" | "media" | "baixa";
    };
    columns: {
      header: string;
      field: ImportField | null;
      confidence: "alta" | "media" | "baixa";
    }[];
  },
  ai: ImportAiSuggestion | null,
) {
  const hinted = ai?.sheets.find((item) => item.name === sheet.name);
  const entity =
    sheet.suggestion.entity ??
    (hinted?.entity && hinted.confidence !== "baixa" ? hinted.entity : null);
  const baseColumns =
    entity && !sheet.suggestion.entity ? suggestColumns(entity, sheet.headers) : sheet.columns;
  const blocked = new Set(
    (hinted?.columns ?? [])
      .filter((column) => column.needsConfirmation)
      .map((column) => column.header),
  );
  const suggestions = Object.fromEntries(
    (hinted?.columns ?? [])
      .filter((column) => column.field && !column.needsConfirmation)
      .map((column) => [column.header, column.field as string]),
  );
  const warnings = [
    ...sheet.warnings,
    ...(hinted?.columns ?? [])
      .filter((column) => column.needsConfirmation)
      .map((column) => `Confirme a coluna "${column.header}". ${column.reason}`),
  ];
  return {
    name: sheet.name,
    entity,
    confidence: sheet.suggestion.entity
      ? sheet.suggestion.confidence
      : (hinted?.confidence ?? "baixa"),
    warnings,
    columns: ai ? applyAiFields(baseColumns, suggestions, IMPORT_FIELDS, blocked) : baseColumns,
    rows: sheet.rows.slice(1),
  };
}

export async function previewImport(context: OrganizationContext, input: unknown) {
  const data = parseInput(previewInputSchema, input, "A prévia da importação está inválida.");
  const drafts = draftsOf(data.sheets);
  const catalog = await loadCatalog(context, phonesOf(drafts));
  const rows = planDrafts(drafts, catalog).map((row) => ({
    ...row,
    values: Object.fromEntries(Object.entries(row.values).filter((entry) => entry[1])),
  }));
  return { rows };
}

export async function executeImport(context: OrganizationContext, input: unknown) {
  const data = parseInput(confirmInputSchema, input, "A confirmação da importação está inválida.");
  const drafts: ImportDraft[] = data.rows.map((row) => ({
    sheet: row.sheet,
    index: row.index,
    entity: row.entity,
    values: row.values,
  }));
  const catalog = await loadCatalog(context, phonesOf(drafts));
  const planned = planDrafts(drafts, catalog);
  const wanted = new Map(
    data.rows.map((row) => [`${row.sheet}:${row.index}:${row.entity}`, row.action]),
  );
  const chosen = planned.map((row) => {
    const request = wanted.get(`${row.sheet}:${row.index}:${row.entity}`) ?? "skip";
    if (request === "skip" || !data.categories.includes(row.entity))
      return { ...row, action: "skip" as const };
    if (row.issues.some((issue) => issue.level === "error")) return { ...row, action: request };
    if (row.action === "link") return { ...row, action: "link" as const };
    if (request === "link" && !row.linkToId) {
      return {
        ...row,
        action: "link" as const,
        issues: [
          ...row.issues,
          { level: "error" as const, message: "Não há um cadastro seguro para associar." },
        ],
      };
    }
    return { ...row, action: request };
  });
  const blocked = chosen.filter(
    (row) =>
      data.categories.includes(row.entity) &&
      row.action !== "skip" &&
      row.issues.some((issue) => issue.level === "error"),
  );
  if (blocked.length > 0) {
    return {
      completed: false as const,
      message: "Corrija ou ignore as linhas com erro antes de importar.",
      rows: chosen,
    };
  }
  const creatingFinance = chosen.some(
    (row) => (row.entity === "CHARGE" || row.entity === "PAYMENT") && row.action === "create",
  );
  if (creatingFinance && !data.financialConfirmed) {
    throw new ValidationError(
      "Confirme a importação financeira antes de gravar cobranças ou pagamentos.",
    );
  }

  const report = {
    found: data.rows.length,
    imported: 0,
    skipped: 0,
    linked: 0,
    failed: 0,
    failures: [] as { summary: string; message: string }[],
  };
  for (const row of chosen) {
    if (!data.categories.includes(row.entity) || row.action === "skip") {
      const reason = row.issues.find((issue) => issue.level === "error");
      if (reason && data.categories.includes(row.entity)) {
        report.failed += 1;
        report.failures.push({ summary: row.summary, message: reason.message });
      } else report.skipped += 1;
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const ids = new Map<string, string>();
      const remember = (row: PlannedRow, domainId: string) => {
        ids.set(row.externalKey, domainId);
        if (row.entity === "CHARGE") ids.set(`draft:${row.sheet}:${row.index}`, domainId);
      };
      const batch = await insertImportBatch(
        {
          organizationId: context.organization.id,
          createdByMembershipId: context.membershipId,
          fileName: data.fileName,
          contentHash: data.contentHash,
          status: "COMPLETED",
          report: {},
        },
        tx,
      );
      const ordered = [...chosen].sort(
        (left, right) => ENTITY_ORDER.indexOf(left.entity) - ENTITY_ORDER.indexOf(right.entity),
      );
      for (let offset = 0; offset < ordered.length; offset += 40) {
        for (const row of ordered.slice(offset, offset + 40)) {
          if (!data.categories.includes(row.entity) || row.action === "skip") continue;
          const domainId = await applyRow(tx, context, row, catalog, ids);
          remember(row, domainId);
          const keyId = `${row.entity}:${row.externalKey}`;
          if (!catalog.importKeys.has(keyId)) {
            await insertImportKey(
              {
                organizationId: context.organization.id,
                entity: row.entity,
                externalKey: row.externalKey,
                domainId,
                batchId: batch.id,
              },
              tx,
            );
            catalog.importKeys.set(keyId, domainId);
          }
          if (row.action === "link") report.linked += 1;
          else report.imported += 1;
        }
      }
      await tx.importBatch.update({ where: { id: batch.id }, data: { report } });
    }, IMPORT_OPTIONS);
  } catch (error) {
    const message =
      error instanceof ValidationError || error instanceof Error
        ? error.message
        : "Falha ao importar.";
    await insertImportBatch({
      organizationId: context.organization.id,
      createdByMembershipId: context.membershipId,
      fileName: data.fileName,
      contentHash: data.contentHash,
      status: "FAILED",
      report: {
        ...report,
        imported: 0,
        linked: 0,
        failed: 1,
        failures: [{ summary: "Importação", message }],
      },
    });
    throw error;
  }

  return { completed: true as const, report };
}

function belongsToOrganization(catalog: ImportCatalog, entity: ImportEntity, id: string) {
  if (entity === "STUDENT")
    return (
      [...catalog.studentsByPhone.values()].some((item) => item.id === id) ||
      [...catalog.studentsByExternalId.values()].some((item) => item.id === id)
    );
  if (entity === "MODALITY")
    return [...catalog.modalitiesByName.values()].some((item) => item.id === id);
  if (entity === "SERVICE")
    return [...catalog.servicesByKey.values()].some((item) => item.id === id);
  if (entity === "CLASS")
    return [...catalog.classesByName.values()].some((list) => list.some((item) => item.id === id));
  if (entity === "ENROLLMENT") return [...catalog.enrollments.values()].includes(id);
  if (entity === "CHARGE") {
    return [...catalog.chargesByCode.values(), ...catalog.chargesByKey.values()].some((list) =>
      list.some((item) => item.id === id),
    );
  }
  return [...catalog.importKeys.entries()].some(
    ([key, domainId]) => key.startsWith("PAYMENT:") && domainId === id,
  );
}

async function applyRow(
  tx: Prisma.TransactionClient,
  context: OrganizationContext,
  row: PlannedRow,
  catalog: ImportCatalog,
  ids: Map<string, string>,
) {
  if (row.action === "link") {
    const linked =
      row.linkToId && !row.linkToId.startsWith("draft:")
        ? row.linkToId
        : ids.get(row.linkToId ?? "");
    if (!linked || !belongsToOrganization(catalog, row.entity, linked)) {
      throw new ValidationError(`Não foi possível associar ${row.summary}.`);
    }
    return linked;
  }
  const text = (field: ImportField) => row.values[field]?.trim() ?? "";
  if (row.entity === "MODALITY") {
    const created = await createModality(
      context,
      { name: text("name"), description: text("description") },
      tx,
    );
    catalog.modalitiesByName.set(normalizeName(created.name), {
      id: created.id,
      name: created.name,
    });
    return created.id;
  }
  if (row.entity === "SERVICE") {
    const modality = catalog.modalitiesByName.get(normalizeName(text("modality")));
    if (!modality) throw new ValidationError(`Modalidade não encontrada para ${row.summary}.`);
    const format = parseServiceFormat(text("format"), text("capacity"));
    const created = await createService(
      context,
      {
        modalityId: modality.id,
        name: text("name"),
        description: text("description"),
        format,
        durationMinutes: text("durationMinutes").replace(/\D/g, ""),
        capacity: format === "GROUP" ? text("capacity") : "",
        price: text("price"),
      },
      tx,
    );
    const hit = {
      id: created.id,
      name: created.name,
      modalityId: modality.id,
      modalityName: modality.name,
      format: created.format,
      durationMinutes: created.durationMinutes,
      capacity: created.capacity,
    };
    catalog.servicesByKey.set(
      `${normalizeName(modality.name)}|${normalizeName(created.name)}`,
      hit,
    );
    const external = normalizeName(text("externalId"));
    if (external) catalog.servicesByExternalId.set(external, hit);
    return created.id;
  }
  if (row.entity === "CLASS") {
    const service = resolveService(text("service"), catalog, text("modality")).hit;
    if (!service) throw new ValidationError(`Serviço não encontrado para ${row.summary}.`);
    let location = catalog.locationsByName.get(normalizeName(text("location")));
    if (!location) {
      const created = await createLocation(
        context,
        { name: text("location"), address: "", notes: "", allowsConcurrentLessons: false },
        tx,
      );
      location = { id: created.id, name: created.name };
      catalog.locationsByName.set(normalizeName(created.name), location);
    }
    const teacher = (catalog.teachersByName.get(normalizeName(text("teacher"))) ?? [])[0];
    if (!teacher) throw new ValidationError(`Professor não encontrado para ${row.summary}.`);
    const days = parseWeekdays(text("weekday")) ?? [];
    const clock = parseClock(text("startTime"));
    const created = await createClass(
      context,
      {
        name: text("name"),
        description: text("description"),
        serviceId: service.id,
        locationId: location.id,
        teacherMembershipId: teacher.membershipId,
        capacity: text("capacity") || String(service.capacity),
        durationMinutes: text("durationMinutes") || String(service.durationMinutes),
        startDate: parseImportDate(text("startDate")),
        endDate: "",
        schedules: days.map((weekday) => ({ weekday, startTime: clock })),
      },
      tx,
    );
    const classKey = normalizeName(text("name"));
    const list = (catalog.classesByName.get(classKey) ?? []).filter(
      (item) => !item.id.startsWith("draft:"),
    );
    const hit = { id: created.classId, name: text("name"), serviceId: service.id };
    list.push(hit);
    catalog.classesByName.set(classKey, list);
    const external = normalizeName(text("externalId"));
    if (external) catalog.classesByExternalId.set(external, hit);
    return created.classId;
  }
  if (row.entity === "STUDENT") {
    const created = await createStudent(
      context,
      {
        name: text("name"),
        phone: text("phone"),
        email: text("email"),
        birthDate: parseImportDate(text("birthDate")) ?? "",
        notes: text("notes"),
      },
      tx,
    );
    const hit = { ...created, status: created.status };
    catalog.studentsByPhone.set(created.phone, hit);
    const external = normalizeName(text("externalId"));
    if (external) catalog.studentsByExternalId.set(external, hit);
    return created.id;
  }
  if (row.entity === "ENROLLMENT") {
    const student = resolveStudent(row, catalog);
    const classHit = resolveClass(text("className"), catalog).hit;
    if (!student || !classHit || classHit.id.startsWith("draft:"))
      throw new ValidationError(`Matrícula incompleta: ${row.summary}.`);
    const created = await enrollStudent(context, classHit.id, student.id, tx);
    catalog.enrollments.set(`${classHit.id}:${student.id}`, created.enrollmentId);
    return created.enrollmentId;
  }
  if (row.entity === "CHARGE") {
    const student = resolveStudent(row, catalog);
    const service = text("service") ? resolveService(text("service"), catalog).hit : undefined;
    if (text("service") && !service)
      throw new ValidationError(`Serviço não encontrado para ${row.summary}.`);
    const classHit = text("className") ? resolveClass(text("className"), catalog).hit : undefined;
    if (classHit?.id.startsWith("draft:"))
      throw new ValidationError(`Turma não encontrada para ${row.summary}.`);
    if (!student) throw new ValidationError(`Aluno não encontrado para ${row.summary}.`);
    const created = await createCharge(
      context,
      {
        studentId: student.id,
        description: text("description"),
        amount: text("amount"),
        dueDate: parseImportDate(text("dueDate")),
        notes: text("notes"),
        serviceId: service?.id ?? "",
        classId: classHit?.id ?? "",
        lessonId: "",
      },
      tx,
    );
    const cents = created.amountCents;
    pushCode(catalog.chargesByCode, normalizeName(text("externalId")), {
      id: created.id,
      remainingCents: cents,
      label: created.description,
    });
    pushCode(catalog.chargesByCode, normalizeName(created.description), {
      id: created.id,
      remainingCents: cents,
      label: created.description,
    });
    return created.id;
  }
  const chargeId =
    ids.get(row.linkToId ?? "") ?? (row.linkToId?.startsWith("draft:") ? undefined : row.linkToId);
  if (!chargeId) throw new ValidationError(`Cobrança não encontrada para ${row.summary}.`);
  const paid = await recordPayment(
    context,
    chargeId,
    {
      amount: text("amount"),
      paidOn: parseImportDate(text("paidOn")),
      method: parsePaymentMethod(text("method")),
      notes: text("notes"),
    },
    tx,
  );
  return paid.paymentId;
}
