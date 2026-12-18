import type { ClassStatus, EnrollmentStatus } from "@/generated/prisma/enums";

export const CLASS_STATUS_LABELS: Record<ClassStatus, string> = {
  ACTIVE: "Ativa",
  INACTIVE: "Pausada",
  ENDED: "Encerrada",
};

export const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatus, string> = {
  ACTIVE: "Matriculado",
  ENDED: "Encerrada",
};
