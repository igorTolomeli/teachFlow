import type { AttendanceStatus, LessonStatus } from "@/generated/prisma/enums";

export const LESSON_STATUS_LABELS: Record<LessonStatus, string> = {
  SCHEDULED: "Agendada",
  COMPLETED: "Realizada",
  CANCELED: "Cancelada",
};

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: "Presente",
  ABSENT: "Ausente",
  EXCUSED: "Justificado",
};

export const LESSON_KIND_LABELS = {
  CLASS: "Turma",
  INDIVIDUAL: "Individual",
  GROUP: "Coletiva avulsa",
} as const;
