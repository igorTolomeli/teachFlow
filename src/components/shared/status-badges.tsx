import type {
  ActiveStatus,
  AttendanceStatus,
  ClassStatus,
  LessonStatus,
} from "@/generated/prisma/enums";
import { Badge } from "@/components/ui/badge";
import { ACTIVE_STATUS_LABELS } from "@/modules/catalog/catalog.labels";
import { CLASS_STATUS_LABELS } from "@/modules/classes/class.labels";
import { CHARGE_STATUS_LABELS } from "@/modules/financial/financial.labels";
import type { ChargeStatus } from "@/modules/financial/financial-state";
import { ATTENDANCE_LABELS, LESSON_STATUS_LABELS } from "@/modules/lessons/lesson.labels";

type Variant = React.ComponentProps<typeof Badge>["variant"];

const ACTIVE_VARIANTS: Record<ActiveStatus, Variant> = { ACTIVE: "success", INACTIVE: "neutral" };
const CLASS_VARIANTS: Record<ClassStatus, Variant> = {
  ACTIVE: "success",
  INACTIVE: "warning",
  ENDED: "neutral",
};
const LESSON_VARIANTS: Record<LessonStatus, Variant> = {
  SCHEDULED: "info",
  COMPLETED: "success",
  CANCELED: "danger",
};
const ATTENDANCE_VARIANTS: Record<AttendanceStatus, Variant> = {
  PRESENT: "success",
  ABSENT: "danger",
  EXCUSED: "warning",
};
const CHARGE_VARIANTS: Record<ChargeStatus, Variant> = {
  PENDING: "info",
  PARTIALLY_PAID: "warning",
  PAID: "success",
  OVERDUE: "danger",
  CANCELED: "neutral",
};

export function ActiveStatusBadge({ status }: { status: ActiveStatus }) {
  return <Badge variant={ACTIVE_VARIANTS[status]}>{ACTIVE_STATUS_LABELS[status]}</Badge>;
}

export function ClassStatusBadge({ status }: { status: ClassStatus }) {
  return <Badge variant={CLASS_VARIANTS[status]}>{CLASS_STATUS_LABELS[status]}</Badge>;
}

export function LessonStatusBadge({ status }: { status: LessonStatus }) {
  return <Badge variant={LESSON_VARIANTS[status]}>{LESSON_STATUS_LABELS[status]}</Badge>;
}

export function AttendanceBadge({ status }: { status: AttendanceStatus | null }) {
  if (!status) return <Badge variant="neutral">Sem registro</Badge>;
  return <Badge variant={ATTENDANCE_VARIANTS[status]}>{ATTENDANCE_LABELS[status]}</Badge>;
}

export function ChargeStatusBadge({ status }: { status: ChargeStatus }) {
  return <Badge variant={CHARGE_VARIANTS[status]}>{CHARGE_STATUS_LABELS[status]}</Badge>;
}
