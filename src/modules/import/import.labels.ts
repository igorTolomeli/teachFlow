import type { ImportEntity, ImportField } from "./import.schemas";

export const IMPORT_ENTITY_LABELS: Record<ImportEntity, string> = {
  STUDENT: "Alunos",
  MODALITY: "Modalidades",
  SERVICE: "Serviços",
  CLASS: "Turmas",
  ENROLLMENT: "Matrículas",
  CHARGE: "Cobranças",
  PAYMENT: "Pagamentos",
};

export const IMPORT_FIELD_LABELS: Record<ImportField, string> = {
  externalId: "Código",
  name: "Nome",
  phone: "Telefone",
  email: "E-mail",
  birthDate: "Nascimento",
  notes: "Observações",
  description: "Descrição",
  modality: "Modalidade",
  format: "Formato",
  durationMinutes: "Duração (min)",
  capacity: "Capacidade",
  price: "Preço",
  service: "Serviço",
  location: "Local",
  teacher: "Professor",
  startDate: "Início",
  weekday: "Dia",
  startTime: "Horário",
  student: "Aluno",
  className: "Turma",
  amount: "Valor",
  dueDate: "Vencimento",
  charge: "Cobrança",
  paidOn: "Data do pagamento",
  method: "Forma",
  confirmation: "Confirmação",
};

export const IMPORT_ACTION_LABELS = {
  create: "Criar",
  skip: "Ignorar",
  link: "Associar ao existente",
} as const;
