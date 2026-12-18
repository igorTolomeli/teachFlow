import { cn } from "cn";
import Link from "next/link";

import { LessonStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { formatTime } from "@/lib/dates";
import { lessonPath } from "@/lib/routes";
import type { LessonSummary } from "@/modules/lessons/lesson.service";

export function AgendaLesson({
  lesson,
  timeZone,
  variant = "row",
}: {
  lesson: LessonSummary;
  timeZone: string;
  variant?: "row" | "column";
}) {
  const canceled = lesson.status === "CANCELED";
  const typeLabel = lesson.format === "INDIVIDUAL" ? "Individual" : "Coletiva";

  if (variant === "column") {
    return (
      <li>
        <Link
          href={lessonPath(lesson.id)}
          className="block rounded-lg bg-muted/70 px-2 py-1.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <p
            className={cn(
              "text-xs font-extrabold tabular-nums",
              canceled && "text-muted-foreground line-through",
            )}
          >
            {formatTime(lesson.startsAt, timeZone)}–{formatTime(lesson.endsAt, timeZone)}
          </p>
          <p
            className={cn(
              "text-sm leading-snug font-bold break-words",
              canceled && "text-muted-foreground",
            )}
          >
            {lesson.title}
          </p>
          <p className="text-[0.6875rem] leading-snug break-words text-muted-foreground">
            {lesson.modalityName}
          </p>
          <p className="text-[0.6875rem] leading-snug break-words text-muted-foreground">
            {lesson.locationName} · {typeLabel} · {lesson.booked}/{lesson.capacity}
            <span className="sr-only"> alunos</span>
          </p>
          {(lesson.status !== "SCHEDULED" || lesson.isMakeup) && (
            <p className="mt-1 flex flex-wrap gap-1">
              {lesson.status !== "SCHEDULED" && <LessonStatusBadge status={lesson.status} />}
              {lesson.isMakeup && <Badge variant="highlight">Reposição</Badge>}
            </p>
          )}
        </Link>
      </li>
    );
  }

  return (
    <li>
      <Link
        href={lessonPath(lesson.id)}
        className="flex min-h-14 items-start gap-3 rounded-xl bg-card px-3 py-2.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <div className="w-12 shrink-0 pt-0.5">
          <p
            className={cn(
              "text-sm font-extrabold tabular-nums",
              canceled && "text-muted-foreground line-through",
            )}
          >
            {formatTime(lesson.startsAt, timeZone)}
          </p>
          <p className="text-[0.6875rem] font-semibold text-muted-foreground tabular-nums">
            {formatTime(lesson.endsAt, timeZone)}
          </p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("truncate font-bold", canceled && "text-muted-foreground")}>
              {lesson.title}
            </span>
            {lesson.status !== "SCHEDULED" && <LessonStatusBadge status={lesson.status} />}
            {lesson.isMakeup && <Badge variant="highlight">Reposição</Badge>}
          </p>
          <p className="truncate text-caption text-muted-foreground">
            {lesson.modalityName} · {lesson.locationName}
          </p>
          <p className="text-caption text-muted-foreground">
            {typeLabel} · {lesson.booked}/{lesson.capacity}
            <span className="sr-only"> alunos</span>
            {lesson.teacherName ? ` · ${lesson.teacherName}` : ""}
          </p>
        </div>
      </Link>
    </li>
  );
}
