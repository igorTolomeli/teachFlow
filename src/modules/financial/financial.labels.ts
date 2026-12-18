import type { PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";

import type { ChargeStatus } from "./financial-state";

export const CHARGE_STATUS_LABELS: Record<ChargeStatus, string> = {
  PENDING: "Pendente",
  PARTIALLY_PAID: "Parcialmente paga",
  PAID: "Paga",
  OVERDUE: "Vencida",
  CANCELED: "Cancelada",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Dinheiro",
  PIX: "Pix",
  TRANSFER: "Transferência",
  CARD: "Cartão",
  OTHER: "Outro",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  CONFIRMED: "Confirmado",
  VOIDED: "Estornado",
};

export const OVERVIEW_PERIOD_LABELS = {
  mes: "Este mês",
  "3m": "Últimos 3 meses",
  "6m": "Últimos 6 meses",
  "12m": "Últimos 12 meses",
  custom: "Período personalizado",
} as const;
