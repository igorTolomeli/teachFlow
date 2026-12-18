import { isLocalDate } from "@/lib/local-time";
import { parseMoneyToCents } from "@/lib/money";
import { normalizePhone } from "@/modules/students/phone";
import { normalizeName } from "@/lib/text";

import type { ImportEntity, ImportField } from "./import.schemas";

export type ColumnSuggestion = {
  header: string;
  field: ImportField | null;
  confidence: "alta" | "media" | "baixa";
};

export type SheetSuggestion = {
  entity: ImportEntity | null;
  ignored: boolean;
  confidence: "alta" | "media" | "baixa";
};

const SHEET_NAMES: Record<string, ImportEntity | "ignore"> = {
  aluno: "STUDENT",
  alunos: "STUDENT",
  cliente: "STUDENT",
  clientes: "STUDENT",
  modalidade: "MODALITY",
  modalidades: "MODALITY",
  esporte: "MODALITY",
  esportes: "MODALITY",
  servico: "SERVICE",
  servicos: "SERVICE",
  plano: "SERVICE",
  planos: "SERVICE",
  turma: "CLASS",
  turmas: "CLASS",
  grupo: "CLASS",
  grupos: "CLASS",
  matricula: "ENROLLMENT",
  matriculas: "ENROLLMENT",
  inscricao: "ENROLLMENT",
  inscricoes: "ENROLLMENT",
  cobranca: "CHARGE",
  cobrancas: "CHARGE",
  mensalidade: "CHARGE",
  mensalidades: "CHARGE",
  pagamento: "PAYMENT",
  pagamentos: "PAYMENT",
  recebimento: "PAYMENT",
  recebimentos: "PAYMENT",
  instrucao: "ignore",
  instrucoes: "ignore",
  "instrucoes de uso": "ignore",
};

const COLUMN_ALIASES: Record<ImportEntity, Record<string, ImportField>> = {
  STUDENT: {
    codigo: "externalId",
    id: "externalId",
    "id externo": "externalId",
    alunoref: "externalId",
    nome: "name",
    aluno: "name",
    cliente: "name",
    "nome completo": "name",
    "nome do aluno": "name",
    telefone: "phone",
    celular: "phone",
    whatsapp: "phone",
    contato: "phone",
    fone: "phone",
    email: "email",
    "e-mail": "email",
    nascimento: "birthDate",
    "data de nascimento": "birthDate",
    aniversario: "birthDate",
    observacoes: "notes",
    obs: "notes",
    notas: "notes",
    turma: "className",
    grupo: "className",
  },
  MODALITY: {
    codigo: "externalId",
    modalidaderef: "externalId",
    nome: "name",
    modalidade: "name",
    esporte: "name",
    descricao: "description",
  },
  SERVICE: {
    codigo: "externalId",
    servicoref: "externalId",
    nome: "name",
    servico: "name",
    plano: "name",
    modalidade: "modality",
    esporte: "modality",
    formato: "format",
    tipo: "format",
    duracao: "durationMinutes",
    "duracao (min)": "durationMinutes",
    "duracao min": "durationMinutes",
    duracaominutos: "durationMinutes",
    minutos: "durationMinutes",
    capacidade: "capacity",
    vagas: "capacity",
    preco: "price",
    valor: "price",
    valorreais: "price",
    mensalidade: "price",
    descricao: "description",
  },
  CLASS: {
    codigo: "externalId",
    turmaref: "externalId",
    nome: "name",
    turma: "name",
    grupo: "name",
    servico: "service",
    plano: "service",
    modalidade: "modality",
    local: "location",
    quadra: "location",
    arena: "location",
    professor: "teacher",
    instrutor: "teacher",
    capacidade: "capacity",
    vagas: "capacity",
    duracao: "durationMinutes",
    "duracao (min)": "durationMinutes",
    inicio: "startDate",
    "data de inicio": "startDate",
    dia: "weekday",
    "dia da semana": "weekday",
    diasemana: "weekday",
    horario: "startTime",
    hora: "startTime",
    descricao: "description",
  },
  ENROLLMENT: {
    codigo: "externalId",
    matricularef: "externalId",
    aluno: "student",
    nome: "student",
    cliente: "student",
    alunoref: "student",
    telefone: "phone",
    celular: "phone",
    whatsapp: "phone",
    turma: "className",
    grupo: "className",
    turmaref: "className",
    datainicio: "startDate",
    "data de inicio": "startDate",
  },
  CHARGE: {
    codigo: "externalId",
    cobrancaref: "externalId",
    aluno: "student",
    nome: "student",
    cliente: "student",
    alunoref: "student",
    telefone: "phone",
    celular: "phone",
    whatsapp: "phone",
    descricao: "description",
    referencia: "description",
    valor: "amount",
    "valor cobrado": "amount",
    valorreais: "amount",
    vencimento: "dueDate",
    "data de vencimento": "dueDate",
    servico: "service",
    servicoref: "service",
    turma: "className",
    turmaref: "className",
    observacoes: "notes",
  },
  PAYMENT: {
    codigo: "externalId",
    pagamentoref: "externalId",
    cobranca: "charge",
    cobrancaref: "charge",
    referencia: "charge",
    aluno: "student",
    nome: "student",
    telefone: "phone",
    celular: "phone",
    valor: "amount",
    "valor pago": "amount",
    "valor recebido": "amount",
    valorreais: "amount",
    data: "paidOn",
    "data do pagamento": "paidOn",
    datapagamento: "paidOn",
    pagamento: "paidOn",
    forma: "method",
    "forma de pagamento": "method",
    formapagamento: "method",
    metodo: "method",
    confirmacao: "confirmation",
    confirmado: "confirmation",
    recebido: "confirmation",
    status: "confirmation",
    observacoes: "notes",
  },
};

export function headerKey(value: string) {
  return normalizeName(value)
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function suggestSheet(name: string, headers: string[]): SheetSuggestion {
  const named = SHEET_NAMES[headerKey(name)];
  if (named === "ignore") return { entity: null, ignored: true, confidence: "alta" };
  if (named) return { entity: named, ignored: false, confidence: "alta" };

  const scores = new Map<ImportEntity, number>();
  for (const entity of Object.keys(COLUMN_ALIASES) as ImportEntity[]) {
    let score = 0;
    for (const header of headers) {
      if (COLUMN_ALIASES[entity][headerKey(header)]) score += 1;
    }
    scores.set(entity, score);
  }
  const ranked = [...scores.entries()].sort((left, right) => right[1] - left[1]);
  const [best, second] = ranked;
  if (!best || best[1] < 2 || (second && second[1] === best[1])) {
    return { entity: null, ignored: false, confidence: "baixa" };
  }
  return { entity: best[0], ignored: false, confidence: best[1] >= 3 ? "alta" : "media" };
}

export function suggestColumns(entity: ImportEntity, headers: string[]): ColumnSuggestion[] {
  const aliases = COLUMN_ALIASES[entity];
  return headers.map((header) => {
    const field = aliases[headerKey(header)] ?? null;
    return { header, field, confidence: field ? "alta" : "baixa" };
  });
}

/** Applies an AI suggestion only to columns the rules left unmapped and not marked ambiguous. */
export function applyAiFields(
  columns: ColumnSuggestion[],
  suggestions: Record<string, string>,
  allowed: readonly ImportField[],
  blocked: ReadonlySet<string> = new Set(),
): ColumnSuggestion[] {
  const fields = new Set<string>(allowed);
  return columns.map((column) => {
    if (column.field || blocked.has(column.header)) return column;
    const suggestion = suggestions[column.header];
    if (!suggestion || !fields.has(suggestion)) return column;
    return { ...column, field: suggestion as ImportField, confidence: "media" };
  });
}

export function parseCsv(text: string): string[][] {
  const source = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
  const first = source.split("\n").find((line) => line.trim()) ?? "";
  const delimiter = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else quoted = false;
      } else cell += char;
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === delimiter) {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (char === "\n") {
      row.push(cell.trim());
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

export function parseImportDate(value: string): string | null {
  const text = value.trim();
  if (!text || text.startsWith("=")) return null;
  if (isLocalDate(text)) return text;
  const match = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(text);
  if (!match) return null;
  const day = match[1].padStart(2, "0");
  const month = match[2].padStart(2, "0");
  const iso = `${match[3]}-${month}-${day}`;
  return isLocalDate(iso) ? iso : null;
}

export function parseClock(value: string): string | null {
  const text = value.trim().toLowerCase().replace("h", ":").replace(/\s/g, "");
  const short = /^(\d{1,2})$/.exec(text);
  if (short) {
    const hour = Number(short[1]);
    return hour >= 0 && hour <= 23 ? `${String(hour).padStart(2, "0")}:00` : null;
  }
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.endsWith(":") ? `${text}00` : text);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  dom: 0,
  segunda: 1,
  seg: 1,
  terca: 2,
  ter: 2,
  quarta: 3,
  qua: 3,
  quinta: 4,
  qui: 4,
  sexta: 5,
  sex: 5,
  sabado: 6,
  sab: 6,
};

/** Names, or 1 = segunda … 7 = domingo. Zero is domingo. */
export function parseWeekdays(value: string): number[] | null {
  const parts = value
    .split(/[,/;]| e /i)
    .map((part) => headerKey(part))
    .filter(Boolean);
  if (parts.length === 0) return null;
  const days: number[] = [];
  for (const part of parts) {
    if (WEEKDAYS[part] !== undefined) {
      days.push(WEEKDAYS[part]);
      continue;
    }
    if (!/^\d$/.test(part)) return null;
    const number = Number(part);
    if (number === 0 || number === 7) days.push(0);
    else if (number >= 1 && number <= 6) days.push(number);
    else return null;
  }
  return [...new Set(days)];
}

export function isAffirmative(value: string) {
  return ["sim", "s", "yes", "pago", "recebido", "confirmado", "ok", "true", "1"].includes(
    headerKey(value),
  );
}

export function isNegative(value: string) {
  return ["nao", "não", "estornado", "cancelado", "false", "0"].includes(headerKey(value));
}

export function parseImportMoney(value: string): number | null {
  const text = value.trim();
  if (!text || text.startsWith("=")) return null;
  return parseMoneyToCents(text);
}

export function parseServiceFormat(value: string, capacity: string): "INDIVIDUAL" | "GROUP" | null {
  const key = headerKey(value);
  if (["individual", "avulsa", "avulso", "particular", "personal"].includes(key))
    return "INDIVIDUAL";
  if (["coletiva", "coletivo", "grupo", "turma", "group"].includes(key)) return "GROUP";
  if (!key && capacity.trim() === "1") return "INDIVIDUAL";
  if (!key && Number(capacity) >= 2) return "GROUP";
  return null;
}

export function parsePaymentMethod(
  value: string,
): "CASH" | "PIX" | "TRANSFER" | "CARD" | "OTHER" | null {
  const key = headerKey(value);
  if (["dinheiro", "cash", "especie"].includes(key)) return "CASH";
  if (key === "pix") return "PIX";
  if (["transferencia", "ted", "doc", "banco"].includes(key)) return "TRANSFER";
  if (["cartao", "credito", "debito", "card"].includes(key)) return "CARD";
  if (["outro", "outros", "other"].includes(key)) return "OTHER";
  return null;
}

export function recordsFromSheet(
  entity: ImportEntity,
  columns: { header: string; field: ImportField | null }[],
  rows: string[][],
): Partial<Record<ImportField, string>>[] {
  return rows
    .map((cells) => {
      const values: Partial<Record<ImportField, string>> = {};
      columns.forEach((column, index) => {
        if (!column.field || values[column.field]) return;
        values[column.field] = cells[index]?.trim() ?? "";
      });
      return values;
    })
    .filter((values) => Object.values(values).some((value) => value));
}

export { normalizePhone };
