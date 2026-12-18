import type { ActiveStatus, ServiceFormat } from "@/generated/prisma/enums";

export const ACTIVE_STATUS_LABELS: Record<ActiveStatus, string> = {
  ACTIVE: "Ativo",
  INACTIVE: "Inativo",
};

export const SERVICE_FORMAT_LABELS: Record<ServiceFormat, string> = {
  INDIVIDUAL: "Individual",
  GROUP: "Coletivo",
};
