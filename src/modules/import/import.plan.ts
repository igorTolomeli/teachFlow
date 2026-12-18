import { createHash } from "node:crypto";

import { centsToInput } from "@/lib/money";
import { normalizeName } from "@/lib/text";
import { normalizePhone } from "@/modules/students/phone";

import {
  isAffirmative,
  isNegative,
  parseClock,
  parseImportDate,
  parseImportMoney,
  parsePaymentMethod,
  parseServiceFormat,
  parseWeekdays,
} from "./import.interpret";
import type { ImportAction, ImportEntity, ImportField } from "./import.schemas";

export type ImportIssue = { level: "error" | "warning"; message: string };

export type ImportDraft = {
  sheet: string;
  index: number;
  entity: ImportEntity;
  values: Partial<Record<ImportField, string>>;
};

export type PlannedRow = ImportDraft & {
  action: ImportAction;
  linkToId: string | null;
  linkLabel: string | null;
  externalKey: string;
  summary: string;
  issues: ImportIssue[];
};

type Named = { id: string; name: string };
type StudentHit = Named & { phone: string; status: string };
type ServiceHit = Named & {
  modalityId: string;
  modalityName: string;
  format: "INDIVIDUAL" | "GROUP";
  durationMinutes: number;
  capacity: number;
};
type ClassHit = Named & { serviceId: string };
type ChargeHit = { id: string; remainingCents: number; label: string };

export type ImportCatalog = {
  studentsByPhone: Map<string, StudentHit>;
  studentsByName: Map<string, StudentHit[]>;
  studentsByExternalId: Map<string, StudentHit>;
  modalitiesByName: Map<string, Named>;
  servicesByKey: Map<string, ServiceHit>;
  servicesByExternalId: Map<string, ServiceHit>;
  classesByName: Map<string, ClassHit[]>;
  classesByExternalId: Map<string, ClassHit>;
  locationsByName: Map<string, Named>;
  teachersByName: Map<string, { membershipId: string; name: string }[]>;
  enrollments: Map<string, string>;
  chargesByKey: Map<string, ChargeHit[]>;
  chargesByCode: Map<string, ChargeHit[]>;
  importKeys: Map<string, string>;
  currentTeacherName: string;
  singleLocationName: string | null;
};

const ORDER: ImportEntity[] = [
  "MODALITY",
  "SERVICE",
  "CLASS",
  "STUDENT",
  "ENROLLMENT",
  "CHARGE",
  "PAYMENT",
];

function stableKey(entity: ImportEntity, raw: string) {
  const text = `${entity}:${raw}`;
  if (text.length <= 180) return text;
  return `${entity}:${createHash("sha256").update(text).digest("hex")}`;
}

function value(row: ImportDraft, field: ImportField) {
  return row.values[field]?.trim() ?? "";
}

function serviceKey(modality: string, name: string) {
  return `${normalizeName(modality)}|${normalizeName(name)}`;
}

function chargeKey(phone: string, description: string, due: string, cents: number) {
  return `${phone}|${normalizeName(description)}|${due}|${cents}`;
}

export function externalKeyOf(row: ImportDraft, phone = "", cents = 0, due = "") {
  const external = value(row, "externalId");
  if (external) return stableKey(row.entity, `ext:${normalizeName(external)}`);
  if (row.entity === "STUDENT") return stableKey(row.entity, `phone:${phone}`);
  if (row.entity === "MODALITY")
    return stableKey(row.entity, `name:${normalizeName(value(row, "name"))}`);
  if (row.entity === "SERVICE") {
    return stableKey(row.entity, `svc:${serviceKey(value(row, "modality"), value(row, "name"))}`);
  }
  if (row.entity === "CLASS") {
    return stableKey(
      row.entity,
      `class:${normalizeName(value(row, "name"))}|${normalizeName(value(row, "service"))}`,
    );
  }
  if (row.entity === "ENROLLMENT") {
    const student = phone || normalizeName(value(row, "student"));
    return stableKey(row.entity, `enr:${student}|${normalizeName(value(row, "className"))}`);
  }
  if (row.entity === "CHARGE") {
    const student = phone || normalizeName(value(row, "student"));
    return stableKey(
      row.entity,
      `chg:${chargeKey(student, value(row, "description"), due, cents)}`,
    );
  }
  return stableKey(
    row.entity,
    `pay:${normalizeName(value(row, "charge"))}|${phone}|${due}|${cents}|${value(row, "method")}`,
  );
}

function unique<T>(items: T[] | undefined) {
  return items && items.length === 1 ? items[0] : null;
}

function planStudent(row: ImportDraft, catalog: ImportCatalog, seen: Set<string>): PlannedRow {
  const issues: ImportIssue[] = [];
  const name = value(row, "name");
  const phone = normalizePhone(value(row, "phone")) ?? "";
  if (name.length < 2) issues.push({ level: "error", message: "Informe o nome do aluno." });
  if (!phone) issues.push({ level: "error", message: "Telefone inválido. Use DDD + número." });
  const email = value(row, "email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    issues.push({ level: "error", message: "E-mail inválido." });
  }
  const birth = value(row, "birthDate");
  if (birth && !parseImportDate(birth)) {
    issues.push({ level: "error", message: "Data de nascimento inválida. Use dia/mês/ano." });
  }
  const names = catalog.studentsByName.get(normalizeName(name)) ?? [];
  if (names.some((student) => student.phone !== phone)) {
    issues.push({
      level: "warning",
      message:
        "Já existe um aluno com este nome e outro telefone. O nome sozinho não une os cadastros.",
    });
  }
  let linkToId: string | null = null;
  let linkLabel: string | null = null;
  let action: ImportAction = "create";
  const key = externalKeyOf(row, phone);
  const imported = catalog.importKeys.get(`${row.entity}:${key}`);
  const existing = phone ? catalog.studentsByPhone.get(phone) : undefined;
  if (phone && seen.has(phone)) {
    action = "skip";
    issues.push({ level: "error", message: "Telefone repetido nesta planilha." });
  } else if (phone) seen.add(phone);
  if (imported || existing) {
    action = "link";
    linkToId = imported ?? existing?.id ?? null;
    linkLabel = existing?.name ?? "Cadastro já importado";
    issues.push({
      level: "warning",
      message: existing
        ? `Este telefone já é de ${existing.name}. A importação associa, sem criar outro aluno.`
        : "Este aluno já foi importado. A importação associa o registro existente.",
    });
  }
  if (issues.some((issue) => issue.level === "error")) action = "skip";
  return {
    ...row,
    values: {
      ...row.values,
      phone: phone || value(row, "phone"),
      birthDate: birth ? (parseImportDate(birth) ?? birth) : "",
    },
    action,
    linkToId,
    linkLabel,
    externalKey: key,
    summary: name || "Aluno sem nome",
    issues,
  };
}

function planModality(row: ImportDraft, catalog: ImportCatalog): PlannedRow {
  const issues: ImportIssue[] = [];
  const name = value(row, "name");
  if (name.length < 2) issues.push({ level: "error", message: "Informe o nome da modalidade." });
  const existing = catalog.modalitiesByName.get(normalizeName(name));
  const key = externalKeyOf(row);
  const imported = catalog.importKeys.get(`${row.entity}:${key}`);
  const link = imported || existing?.id;
  if (link) {
    issues.push({ level: "warning", message: "Esta modalidade já existe e será associada." });
  }
  return {
    ...row,
    action: issues.some((issue) => issue.level === "error") ? "skip" : link ? "link" : "create",
    linkToId: link ?? null,
    linkLabel: existing?.name ?? null,
    externalKey: key,
    summary: name || "Modalidade sem nome",
    issues,
  };
}

function planService(row: ImportDraft, catalog: ImportCatalog, hints: ImportHints): PlannedRow {
  const issues: ImportIssue[] = [];
  const name = value(row, "name");
  const modality = value(row, "modality");
  const format = parseServiceFormat(value(row, "format"), value(row, "capacity"));
  const price = parseImportMoney(value(row, "price"));
  const duration = Number(value(row, "durationMinutes").replace(/\D/g, ""));
  if (name.length < 2) issues.push({ level: "error", message: "Informe o nome do serviço." });
  if (!catalog.modalitiesByName.has(normalizeName(modality))) {
    issues.push({
      level: "error",
      message: "Modalidade não encontrada. Importe ou cadastre a modalidade antes.",
    });
  }
  if (!format)
    issues.push({ level: "error", message: "Informe o formato: individual ou coletivo." });
  if (price === null || price <= 0) issues.push({ level: "error", message: "Preço inválido." });
  if (!Number.isInteger(duration) || duration < 5 || duration > 1440) {
    issues.push({ level: "error", message: "Duração inválida. Use minutos, de 5 a 1440." });
  }
  const values = { ...row.values };
  if (format === "GROUP") {
    let capacity = Number(value(row, "capacity"));
    if (!Number.isInteger(capacity) || capacity < 2) {
      const hinted = value(row, "modality")
        ? hints.capacityByService.get(hintKey(value(row, "modality"), value(row, "name")))
        : hints.capacityByService.get(hintKey(value(row, "name")));
      if (hinted && hinted >= 2) {
        capacity = hinted;
        values.capacity = String(hinted);
        issues.push({
          level: "warning",
          message: `Capacidade vazia. Será usada a maior capacidade das turmas deste serviço: ${hinted}.`,
        });
      }
    }
    if (!Number.isInteger(capacity) || capacity < 2) {
      issues.push({
        level: "error",
        message: "Serviço coletivo precisa de capacidade de pelo menos 2.",
      });
    }
  }
  const existing = catalog.servicesByKey.get(serviceKey(modality, name));
  const key = externalKeyOf(row);
  const imported = catalog.importKeys.get(`${row.entity}:${key}`);
  const link = imported || existing?.id;
  if (link) issues.push({ level: "warning", message: "Este serviço já existe e será associado." });
  return {
    ...row,
    values: {
      ...values,
      price: price ? centsToInput(price) : value(row, "price"),
      format: format ?? value(row, "format"),
    },
    action: issues.some((issue) => issue.level === "error") ? "skip" : link ? "link" : "create",
    linkToId: link ?? null,
    linkLabel: existing?.name ?? null,
    externalKey: key,
    summary: name || "Serviço sem nome",
    issues,
  };
}

function planClass(row: ImportDraft, catalog: ImportCatalog, hints: ImportHints): PlannedRow {
  const issues: ImportIssue[] = [];
  const values = { ...row.values };
  const name = value(row, "name");
  const serviceName = value(row, "service");
  if (name.length < 2) issues.push({ level: "error", message: "Informe o nome da turma." });
  const resolved = resolveService(serviceName, catalog, value(row, "modality"));
  const service = resolved.hit ?? undefined;
  if (!service) {
    issues.push({
      level: "error",
      message: resolved.ambiguous
        ? "Há mais de um serviço com este nome. Informe a modalidade ou um nome único."
        : "Serviço da turma não encontrado.",
    });
  }
  if (service?.format === "INDIVIDUAL") values.capacity = "1";
  else if (!value(row, "capacity") && service) values.capacity = String(service.capacity);
  if (!value(row, "durationMinutes") && service)
    values.durationMinutes = String(service.durationMinutes);
  let location = value(row, "location");
  if (!location && catalog.singleLocationName) {
    location = catalog.singleLocationName;
    values.location = location;
    issues.push({
      level: "warning",
      message: `Local vazio. Será usado o único local cadastrado: ${location}.`,
    });
  }
  const knownLocation = catalog.locationsByName.get(normalizeName(location));
  if (!location) issues.push({ level: "error", message: "Informe o local da turma." });
  else if (!knownLocation) {
    issues.push({
      level: "warning",
      message: `O local "${location}" ainda não existe e será cadastrado.`,
    });
  }
  let teacher = value(row, "teacher");
  if (!teacher) {
    teacher = catalog.currentTeacherName;
    values.teacher = teacher;
    issues.push({
      level: "warning",
      message: "Professor vazio. Será você, da conta que está importando.",
    });
  }
  const teachers = catalog.teachersByName.get(normalizeName(teacher)) ?? [];
  if (teachers.length !== 1) {
    issues.push({
      level: "error",
      message: "Professor não identificado. Use o nome exato de um professor da organização.",
    });
  }
  if (!parseImportDate(value(row, "startDate"))) {
    const hinted =
      hints.startByClass.get(normalizeName(value(row, "externalId"))) ??
      hints.startByClass.get(normalizeName(name));
    if (hinted) {
      values.startDate = hinted;
      issues.push({
        level: "warning",
        message: `Data de início vazia. Será usada a primeira matrícula desta turma: ${hinted}.`,
      });
    } else {
      issues.push({ level: "error", message: "Data de início inválida." });
    }
  }
  if (!parseWeekdays(value(row, "weekday")))
    issues.push({ level: "error", message: "Dia da semana inválido." });
  if (!parseClock(value(row, "startTime")))
    issues.push({ level: "error", message: "Horário inválido. Use HH:MM." });
  const sameName = catalog.classesByName.get(normalizeName(name)) ?? [];
  if (sameName.length > 0) {
    issues.push({
      level: "warning",
      message: "Já existe turma com este nome. Um nome igual não significa que seja a mesma turma.",
    });
  }
  const key = externalKeyOf(row);
  const imported = catalog.importKeys.get(`${row.entity}:${key}`);
  return {
    ...row,
    values,
    action: issues.some((issue) => issue.level === "error") ? "skip" : imported ? "link" : "create",
    linkToId: imported ?? null,
    linkLabel: imported ? name : null,
    externalKey: key,
    summary: name || "Turma sem nome",
    issues,
  };
}

export function resolveStudent(row: ImportDraft, catalog: ImportCatalog) {
  const phone = normalizePhone(value(row, "phone"));
  if (phone) {
    const byPhone = catalog.studentsByPhone.get(phone);
    if (byPhone) return byPhone;
  }
  const ref = normalizeName(value(row, "student") || value(row, "externalId"));
  const byRef = ref ? catalog.studentsByExternalId.get(ref) : undefined;
  if (byRef) return byRef;
  const named =
    catalog.studentsByName.get(normalizeName(value(row, "student") || value(row, "name"))) ?? [];
  return unique(named);
}

export function resolveClass(className: string, catalog: ImportCatalog) {
  const key = normalizeName(className);
  const named = catalog.classesByName.get(key) ?? [];
  const uniqueName = unique(named);
  if (uniqueName) return { hit: uniqueName, ambiguous: false };
  const byRef = key ? catalog.classesByExternalId.get(key) : undefined;
  if (byRef) return { hit: byRef, ambiguous: false };
  return { hit: null, ambiguous: named.length > 1 };
}

export function resolveService(serviceName: string, catalog: ImportCatalog, modality = "") {
  const key = normalizeName(serviceName);
  let named = [...catalog.servicesByKey.values()].filter(
    (item) => normalizeName(item.name) === key,
  );
  if (modality) {
    const scoped = named.filter(
      (item) => normalizeName(item.modalityName) === normalizeName(modality),
    );
    if (scoped.length > 0) named = scoped;
  }
  if (named.length === 1) return { hit: named[0], ambiguous: false };
  const byRef = key ? catalog.servicesByExternalId.get(key) : undefined;
  if (byRef) return { hit: byRef, ambiguous: false };
  return { hit: null, ambiguous: named.length > 1 };
}

type ImportHints = {
  capacityByService: Map<string, number>;
  startByClass: Map<string, string>;
};

function hintKey(...parts: string[]) {
  return parts.map((part) => normalizeName(part)).join("|");
}

function collectHints(drafts: ImportDraft[]): ImportHints {
  const capacityByService = new Map<string, number>();
  const startByClass = new Map<string, string>();
  for (const row of drafts) {
    if (row.entity === "CLASS") {
      const capacity = Number(value(row, "capacity"));
      if (!Number.isInteger(capacity) || capacity < 2) continue;
      for (const key of [
        hintKey(value(row, "modality"), value(row, "service")),
        hintKey(value(row, "service")),
      ]) {
        if (!key || key === "|") continue;
        capacityByService.set(key, Math.max(capacityByService.get(key) ?? 0, capacity));
      }
    }
    if (row.entity === "ENROLLMENT") {
      const start = parseImportDate(value(row, "startDate"));
      const classKey = normalizeName(value(row, "className"));
      if (!start || !classKey) continue;
      const current = startByClass.get(classKey);
      if (!current || start < current) startByClass.set(classKey, start);
    }
  }
  return { capacityByService, startByClass };
}

function planEnrollment(row: ImportDraft, catalog: ImportCatalog): PlannedRow {
  const issues: ImportIssue[] = [];
  const student = resolveStudent(row, catalog);
  const phone = normalizePhone(value(row, "phone")) ?? student?.phone ?? "";
  const classes = catalog.classesByName.get(normalizeName(value(row, "className"))) ?? [];
  const classHit = resolveClass(value(row, "className"), catalog).hit;
  if (!student) {
    issues.push({
      level: "error",
      message: phone
        ? "Aluno não encontrado por este telefone."
        : "Não foi possível identificar o aluno com segurança. Informe o telefone ou o código.",
    });
  }
  if (!classHit) {
    issues.push({
      level: "error",
      message: classes.length > 1 ? "Há mais de uma turma com este nome." : "Turma não encontrada.",
    });
  }
  const pair = student && classHit ? `${classHit.id}:${student.id}` : "";
  const key = externalKeyOf(row, phone);
  const imported = catalog.importKeys.get(`${row.entity}:${key}`);
  const existingEnrollment = pair ? catalog.enrollments.get(pair) : undefined;
  const linked = imported || existingEnrollment || "";
  if (linked)
    issues.push({ level: "warning", message: "Esta matrícula já existe e será associada." });
  return {
    ...row,
    values: { ...row.values, phone: phone || value(row, "phone") },
    action: issues.some((issue) => issue.level === "error") ? "skip" : linked ? "link" : "create",
    linkToId: imported ?? existingEnrollment ?? null,
    linkLabel: classHit && student ? `${student.name} · ${classHit.name}` : null,
    externalKey: key,
    summary: `${value(row, "student") || value(row, "name") || "Aluno"} · ${value(row, "className") || "Turma"}`,
    issues,
  };
}

function planCharge(row: ImportDraft, catalog: ImportCatalog): PlannedRow {
  const issues: ImportIssue[] = [];
  const student = resolveStudent(row, catalog);
  const phone = normalizePhone(value(row, "phone")) ?? student?.phone ?? "";
  const due = parseImportDate(value(row, "dueDate"));
  const cents = parseImportMoney(value(row, "amount"));
  if (!student)
    issues.push({
      level: "error",
      message: "Aluno da cobrança não identificado. Informe o telefone ou o código.",
    });
  if (value(row, "description").length < 2)
    issues.push({ level: "error", message: "Informe a descrição da cobrança." });
  if (!due) issues.push({ level: "error", message: "Vencimento inválido." });
  if (cents === null || cents <= 0)
    issues.push({ level: "error", message: "Valor da cobrança inválido." });
  const serviceName = value(row, "service");
  if (serviceName) {
    const service = resolveService(serviceName, catalog);
    if (!service.hit) {
      issues.push({
        level: "error",
        message: service.ambiguous
          ? "Há mais de um serviço com este nome na cobrança."
          : "Serviço citado na cobrança não foi encontrado.",
      });
    }
  }
  const className = value(row, "className");
  if (className && !resolveClass(className, catalog).hit) {
    issues.push({
      level: "error",
      message: resolveClass(className, catalog).ambiguous
        ? "Há mais de uma turma com este nome."
        : "Turma citada na cobrança não foi encontrada.",
    });
  }
  const key = externalKeyOf(row, phone, cents ?? 0, due ?? "");
  const imported = catalog.importKeys.get(`${row.entity}:${key}`);
  const matches =
    catalog.chargesByKey.get(chargeKey(phone, value(row, "description"), due ?? "", cents ?? 0)) ??
    [];
  if (!imported && matches.length > 0) {
    issues.push({
      level: "warning",
      message:
        "Já existe cobrança igual para este aluno. Confirme se deve criar outra ou associar.",
    });
  }
  return {
    ...row,
    values: {
      ...row.values,
      phone: phone || value(row, "phone"),
      dueDate: due ?? value(row, "dueDate"),
      amount: cents ? centsToInput(cents) : value(row, "amount"),
    },
    action: issues.some((issue) => issue.level === "error") ? "skip" : imported ? "link" : "create",
    linkToId: imported ?? null,
    linkLabel: imported ? value(row, "description") : null,
    externalKey: key,
    summary: `${value(row, "description") || "Cobrança"} · ${value(row, "student") || value(row, "name")}`,
    issues,
  };
}

function planPayment(
  row: ImportDraft,
  catalog: ImportCatalog,
  chargeAmounts: Map<string, number>,
): PlannedRow {
  const issues: ImportIssue[] = [];
  const confirmation = value(row, "confirmation");
  const phone = normalizePhone(value(row, "phone")) ?? "";
  const paidOn = parseImportDate(value(row, "paidOn"));
  const cents = parseImportMoney(value(row, "amount"));
  const method = parsePaymentMethod(value(row, "method"));
  if (isNegative(confirmation)) {
    issues.push({
      level: "error",
      message:
        "Estorno ou pagamento não confirmado não entra pela planilha. Registre o estorno na cobrança, com motivo.",
    });
  } else if (!isAffirmative(confirmation)) {
    issues.push({
      level: "error",
      message:
        "A planilha não diz que este pagamento foi recebido. Marque a confirmação como sim para importar.",
    });
  }
  if (!paidOn) issues.push({ level: "error", message: "Data do pagamento inválida." });
  if (cents === null || cents <= 0)
    issues.push({ level: "error", message: "Valor do pagamento inválido." });
  if (!method) issues.push({ level: "error", message: "Forma de pagamento não reconhecida." });
  const chargeCode = normalizeName(value(row, "charge"));
  const coded = chargeCode ? (catalog.chargesByCode.get(chargeCode) ?? []) : [];
  const byPhone = catalog.chargesByCode.get(`phone:${phone}`) ?? [];
  const charge = unique(coded) ?? (coded.length === 0 ? unique(byPhone) : null);
  if (!charge) {
    issues.push({
      level: "error",
      message:
        "Cobrança do pagamento não identificada. Use o código da cobrança ou deixe só uma cobrança para o aluno.",
    });
  } else if (charge && cents) {
    const used = (chargeAmounts.get(charge.id) ?? 0) + cents;
    chargeAmounts.set(charge.id, used);
    if (used > charge.remainingCents) {
      issues.push({ level: "error", message: "A soma dos pagamentos passa o saldo da cobrança." });
    }
  }
  const key = externalKeyOf(row, phone, cents ?? 0, paidOn ?? "");
  const imported = catalog.importKeys.get(`${row.entity}:${key}`);
  if (imported)
    issues.push({ level: "warning", message: "Este pagamento já foi importado e será associado." });
  return {
    ...row,
    values: {
      ...row.values,
      phone: phone || value(row, "phone"),
      paidOn: paidOn ?? value(row, "paidOn"),
      amount: cents ? centsToInput(cents) : value(row, "amount"),
      method: method ?? value(row, "method"),
    },
    action: issues.some((issue) => issue.level === "error") ? "skip" : imported ? "link" : "create",
    linkToId: imported ?? charge?.id ?? null,
    linkLabel: charge?.label ?? null,
    externalKey: key,
    summary: `${value(row, "student") || "Pagamento"} · ${value(row, "amount")}`,
    issues,
  };
}

function rememberDraft(catalog: ImportCatalog, row: PlannedRow) {
  const id =
    row.linkToId && !row.linkToId.startsWith("draft:")
      ? row.linkToId
      : `draft:${row.sheet}:${row.index}`;
  if (row.entity === "STUDENT") {
    const phone = row.values.phone ?? "";
    const hit = { id, name: row.summary, phone, status: "ACTIVE" };
    if (phone) catalog.studentsByPhone.set(phone, hit);
    const external = normalizeName(row.values.externalId ?? "");
    if (external) catalog.studentsByExternalId.set(external, hit);
  }
  if (row.entity === "MODALITY") {
    catalog.modalitiesByName.set(normalizeName(row.values.name ?? ""), {
      id,
      name: row.values.name ?? row.summary,
    });
  }
  if (row.entity === "SERVICE") {
    const modality = catalog.modalitiesByName.get(normalizeName(row.values.modality ?? ""));
    const hit: ServiceHit = {
      id,
      name: row.values.name ?? row.summary,
      modalityId: modality?.id ?? "",
      modalityName: row.values.modality ?? "",
      format: row.values.format === "GROUP" ? "GROUP" : "INDIVIDUAL",
      durationMinutes: Number(row.values.durationMinutes) || 60,
      capacity: Number(row.values.capacity) || 1,
    };
    catalog.servicesByKey.set(
      `${normalizeName(row.values.modality ?? "")}|${normalizeName(row.values.name ?? "")}`,
      hit,
    );
    const external = normalizeName(row.values.externalId ?? "");
    if (external) catalog.servicesByExternalId.set(external, hit);
  }
  if (row.entity === "CLASS") {
    const key = normalizeName(row.values.name ?? "");
    const hit = { id, name: row.values.name ?? row.summary, serviceId: "" };
    const list = catalog.classesByName.get(key) ?? [];
    if (!list.some((item) => item.id === id)) list.push(hit);
    catalog.classesByName.set(key, list);
    const external = normalizeName(row.values.externalId ?? "");
    if (external) catalog.classesByExternalId.set(external, hit);
  }
}

function rememberCharge(catalog: ImportCatalog, code: string, hit: ChargeHit) {
  if (!code) return;
  const current = catalog.chargesByCode.get(code) ?? [];
  current.push(hit);
  catalog.chargesByCode.set(code, current);
}

export function planDrafts(drafts: ImportDraft[], catalog: ImportCatalog): PlannedRow[] {
  for (const row of drafts) {
    if (row.entity !== "CHARGE") continue;
    const student = resolveStudent(row, catalog);
    const phone = normalizePhone(value(row, "phone")) ?? student?.phone ?? "";
    const cents = parseImportMoney(value(row, "amount")) ?? 0;
    const hit = {
      id: `draft:${row.sheet}:${row.index}`,
      remainingCents: cents,
      label: value(row, "description") || value(row, "externalId"),
    };
    rememberCharge(catalog, normalizeName(value(row, "externalId")), hit);
    rememberCharge(catalog, normalizeName(value(row, "description")), hit);
    rememberCharge(catalog, `phone:${phone}`, hit);
  }
  const hints = collectHints(drafts);
  const seenPhones = new Set<string>();
  const chargeAmounts = new Map<string, number>();
  const ordered = [...drafts].sort(
    (left, right) =>
      ORDER.indexOf(left.entity) - ORDER.indexOf(right.entity) || left.index - right.index,
  );
  const seenKeys = new Set<string>();
  return ordered.map((row) => {
    const planned =
      row.entity === "STUDENT"
        ? planStudent(row, catalog, seenPhones)
        : row.entity === "MODALITY"
          ? planModality(row, catalog)
          : row.entity === "SERVICE"
            ? planService(row, catalog, hints)
            : row.entity === "CLASS"
              ? planClass(row, catalog, hints)
              : row.entity === "ENROLLMENT"
                ? planEnrollment(row, catalog)
                : row.entity === "CHARGE"
                  ? planCharge(row, catalog)
                  : planPayment(row, catalog, chargeAmounts);
    if (planned.action === "create" && seenKeys.has(planned.externalKey)) {
      return {
        ...planned,
        action: "skip" as const,
        issues: [
          ...planned.issues,
          { level: "error" as const, message: "Registro repetido nesta planilha." },
        ],
      };
    }
    seenKeys.add(planned.externalKey);
    if (planned.action !== "skip") rememberDraft(catalog, planned);
    return planned;
  });
}
