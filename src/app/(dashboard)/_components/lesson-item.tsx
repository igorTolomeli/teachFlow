import { cn } from "cn";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import { LessonStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { formatShortDate, formatTime } from "@/lib/dates";
import { lessonPath } from "@/lib/routes";
import type { LessonSummary } from "@/modules/lessons/lesson.service";

/** One lesson in agenda-like lists (agenda, dashboard, student and class pages). */
export function LessonItem({
  lesson,
  timeZone,
  showDate = false,
  trailing,
}: {
  lesson: LessonSummary;
  timeZone: string;
  showDate?: boolean;
  trailing?: React.ReactNode;
}) {
  const canceled = lesson.status === "CANCELED";
  return (
    <li>
      <Link
        href={lessonPath(lesson.id)}
        className="group flex items-center gap-3 rounded-lg px-2 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 sm:gap-4"
      >
        <div className="w-14 shrink-0 text-center sm:w-16">
          {showDate && (
            <p className="text-[0.6875rem] font-bold whitespace-nowrap text-muted-foreground uppercase">
              {formatShortDate(lesson.startsAt, timeZone)}
            </p>
          )}
          <p
            className={cn(
              "text-subtitle tabular-nums",
              canceled && "text-muted-foreground line-through",
            )}
          >
            {formatTime(lesson.startsAt, timeZone)}
          </p>
          <p className="text-[0.6875rem] font-semibold text-muted-foreground tabular-nums">
            até {formatTime(lesson.endsAt, timeZone)}
          </p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold">
            <span className={cn("truncate", canceled && "text-muted-foreground")}>
              {lesson.title}
            </span>
            {lesson.status !== "SCHEDULED" && <LessonStatusBadge status={lesson.status} />}
            {lesson.isMakeup && <Badge variant="highlight">Reposição</Badge>}
          </p>
          <p className="truncate text-caption text-muted-foreground">
            {lesson.modalityName} · {lesson.locationName} · {lesson.teacherName}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {trailing ?? (
            <span className="text-caption font-bold text-muted-foreground tabular-nums">
              {lesson.booked}/{lesson.capacity}
              <span className="sr-only"> alunos</span>
            </span>
          )}
          <ChevronRightIcon
            className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </div>
      </Link>
    </li>
  );
}
