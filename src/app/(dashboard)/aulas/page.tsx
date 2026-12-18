import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { requireOrganizationContext } from "@/lib/auth/session";
import { formatTime } from "@/lib/dates";
import {
  addDays,
  addMonths,
  isLocalDate,
  startOfMonth,
  startOfWeek,
  toLocalDate,
  type LocalDate,
} from "@/lib/local-time";
import { lessonPath, routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { listLocations, listModalities } from "@/modules/catalog/catalog.service";
import { LESSON_STATUS_LABELS } from "@/modules/lessons/lesson.labels";
import { LESSON_STATUSES } from "@/modules/lessons/lesson.schemas";
import { listLessons, type LessonSummary } from "@/modules/lessons/lesson.service";

import { LessonItem } from "../_components/lesson-item";

export const metadata: Metadata = { title: "Aulas" };

const VIEWS = [
  { value: "dia", label: "Dia" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mês" },
] as const;
type View = (typeof VIEWS)[number]["value"];

const WEEK_HEADER = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function utcDate(date: LocalDate) {
  return new Date(`${date}T12:00:00Z`);
}

const formatters = {
  day: new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }),
  dayShort: new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }),
  dayMonth: new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }),
  month: new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }),
};

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function range(view: View, date: LocalDate) {
  if (view === "dia") return { from: date, to: date };
  if (view === "semana") {
    const from = startOfWeek(date);
    return { from, to: addDays(from, 6) };
  }
  const monthStart = startOfMonth(date);
  const from = startOfWeek(monthStart);
  const monthEnd = addDays(addMonths(monthStart, 1), -1);
  return { from, to: addDays(startOfWeek(monthEnd), 6) };
}

function shift(view: View, date: LocalDate, direction: 1 | -1) {
  if (view === "dia") return addDays(date, direction);
  if (view === "semana") return addDays(date, 7 * direction);
  return addMonths(date, direction);
}

function heading(view: View, date: LocalDate, from: LocalDate, to: LocalDate) {
  if (view === "dia") return formatters.day.format(utcDate(date));
  if (view === "semana") {
    return `${formatters.dayMonth.format(utcDate(from))} – ${formatters.dayMonth.format(utcDate(to))}`;
  }
  return formatters.month.format(utcDate(date));
}

export default async function LessonsPage(props: PageProps<"/aulas">) {
  const { context } = await requireOrganizationContext();
  const timeZone = context.organization.timezone;
  const today = toLocalDate(new Date(), timeZone);
  const params = await props.searchParams;

  const view: View =
    VIEWS.find((option) => option.value === single(params.view))?.value ?? "semana";
  const requestedDate = single(params.data) ?? "";
  const date = isLocalDate(requestedDate) ? requestedDate : today;
  const [modalities, locations] = await Promise.all([
    listModalities(context),
    listLocations(context),
  ]);
  const modalityId = modalities.find((item) => item.id === single(params.modalidade))?.id ?? "";
  const locationId = locations.find((item) => item.id === single(params.local))?.id ?? "";
  const status = LESSON_STATUSES.find((item) => item === single(params.status)) ?? "";

  const { from, to } = range(view, date);
  const lessons = await listLessons(context, { from, to, modalityId, locationId, status });
  const byDay = new Map<LocalDate, LessonSummary[]>();
  for (const lesson of lessons) {
    const day = toLocalDate(lesson.startsAt, timeZone);
    byDay.set(day, [...(byDay.get(day) ?? []), lesson]);
  }

  function href(next: { view?: View; date?: LocalDate }) {
    const search = new URLSearchParams();
    search.set("view", next.view ?? view);
    search.set("data", next.date ?? date);
    if (modalityId) search.set("modalidade", modalityId);
    if (locationId) search.set("local", locationId);
    if (status) search.set("status", status);
    return `${routes.lessons}?${search.toString()}`;
  }
  const filtered = Boolean(modalityId || locationId || status);
  const days = Array.from(
    { length: (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 },
    (_, index) => addDays(from, index),
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          title="Aulas"
          description="Agenda de aulas individuais, coletivas e das turmas."
        />
        <Button asChild>
          <Link href={`${routes.newLesson}?data=${date < today ? today : date}`}>
            <PlusIcon />
            Nova aula
          </Link>
        </Button>
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" asChild>
            <Link href={href({ date: shift(view, date, -1) })} aria-label="Período anterior">
              <ChevronLeftIcon />
            </Link>
          </Button>
          <Button variant="outline" size="icon" asChild>
            <Link href={href({ date: shift(view, date, 1) })} aria-label="Próximo período">
              <ChevronRightIcon />
            </Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href={href({ date: today })}>Hoje</Link>
          </Button>
          <h2 className="ml-1 text-subtitle first-letter:uppercase">
            {heading(view, date, from, to)}
          </h2>
        </div>
        <nav aria-label="Visualização" className="flex gap-1 rounded-lg bg-muted p-1 lg:w-fit">
          {VIEWS.map((option) => (
            <Link
              key={option.value}
              href={href({ view: option.value })}
              aria-current={option.value === view ? "page" : undefined}
              className={cn(
                "flex-1 rounded-md px-4 py-2 text-center text-sm font-bold text-muted-foreground transition-colors lg:flex-none",
                option.value === view && "bg-card text-foreground shadow-xs",
              )}
            >
              {option.label}
            </Link>
          ))}
        </nav>
      </div>

      <Form action="" className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <input type="hidden" name="view" value={view} />
        <input type="hidden" name="data" value={date} />
        <label htmlFor="modalidade" className="sr-only">
          Modalidade
        </label>
        <NativeSelect
          id="modalidade"
          name="modalidade"
          defaultValue={modalityId}
          className="sm:w-48"
        >
          <NativeSelectOption value="">Todas as modalidades</NativeSelectOption>
          {modalities.map((modality) => (
            <NativeSelectOption key={modality.id} value={modality.id}>
              {modality.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <label htmlFor="local" className="sr-only">
          Local
        </label>
        <NativeSelect id="local" name="local" defaultValue={locationId} className="sm:w-48">
          <NativeSelectOption value="">Todos os locais</NativeSelectOption>
          {locations.map((location) => (
            <NativeSelectOption key={location.id} value={location.id}>
              {location.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <label htmlFor="status" className="sr-only">
          Status
        </label>
        <NativeSelect id="status" name="status" defaultValue={status} className="sm:w-44">
          <NativeSelectOption value="">Todos os status</NativeSelectOption>
          {LESSON_STATUSES.map((item) => (
            <NativeSelectOption key={item} value={item}>
              {LESSON_STATUS_LABELS[item]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <div className="flex gap-2">
          <Button type="submit" variant="secondary" className="flex-1 sm:flex-none">
            Filtrar
          </Button>
          {filtered && (
            <Button variant="ghost" asChild>
              <Link href={`${routes.lessons}?view=${view}&data=${date}`}>Limpar</Link>
            </Button>
          )}
        </div>
      </Form>

      {view === "mes" ? (
        <MonthGrid
          days={days}
          month={date.slice(0, 7)}
          today={today}
          byDay={byDay}
          timeZone={timeZone}
          dayHref={(day) => href({ view: "dia", date: day })}
        />
      ) : lessons.length === 0 ? (
        <EmptyState
          icon={CalendarDaysIcon}
          title={
            filtered
              ? "Nenhuma aula com esses filtros"
              : view === "dia"
                ? "Nenhuma aula neste dia"
                : "Nenhuma aula nesta semana"
          }
          description={
            filtered
              ? "Revise os filtros de modalidade, local ou status."
              : "Agende uma aula avulsa ou crie uma turma com horários fixos."
          }
          action={
            filtered ? undefined : (
              <Button asChild>
                <Link href={`${routes.newLesson}?data=${date < today ? today : date}`}>
                  <PlusIcon />
                  Agendar aula
                </Link>
              </Button>
            )
          }
        />
      ) : view === "dia" ? (
        <Card className="gap-0 p-2 sm:p-3">
          <ul className="divide-y divide-border">
            {lessons.map((lesson) => (
              <LessonItem key={lesson.id} lesson={lesson} timeZone={timeZone} />
            ))}
          </ul>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {days.map((day) => {
            const items = byDay.get(day) ?? [];
            return (
              <Card
                key={day}
                className={cn("gap-1 p-2 sm:p-3", day === today && "ring-2 ring-primary")}
              >
                <Link
                  href={href({ view: "dia", date: day })}
                  className="flex items-center justify-between px-2 pt-1 text-sm font-bold capitalize hover:underline"
                >
                  {formatters.dayShort.format(utcDate(day))}
                  <span className="text-caption font-semibold text-muted-foreground normal-case">
                    {items.length === 0 ? "Sem aulas" : `${items.length} aula(s)`}
                  </span>
                </Link>
                {items.length > 0 && (
                  <ul className="divide-y divide-border">
                    {items.map((lesson) => (
                      <LessonItem key={lesson.id} lesson={lesson} timeZone={timeZone} />
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

function MonthGrid({
  days,
  month,
  today,
  byDay,
  timeZone,
  dayHref,
}: {
  days: LocalDate[];
  month: string;
  today: LocalDate;
  byDay: Map<LocalDate, LessonSummary[]>;
  timeZone: string;
  dayHref: (day: LocalDate) => string;
}) {
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="grid grid-cols-7 border-b border-border bg-muted">
        {WEEK_HEADER.map((label) => (
          <p
            key={label}
            className="py-2 text-center text-[0.6875rem] font-bold text-muted-foreground uppercase"
          >
            {label}
          </p>
        ))}
      </div>
      <ol className="grid grid-cols-7">
        {days.map((day) => {
          const items = byDay.get(day) ?? [];
          const outside = !day.startsWith(month);
          return (
            <li
              key={day}
              className={cn(
                "min-h-16 border-r border-b border-border p-1 sm:min-h-28 sm:p-1.5 [&:nth-child(7n)]:border-r-0",
                outside && "bg-muted/50",
              )}
            >
              <Link
                href={dayHref(day)}
                className={cn(
                  "flex size-7 items-center justify-center rounded-full text-xs font-bold tabular-nums hover:bg-muted",
                  outside && "text-muted-foreground",
                  day === today && "bg-primary text-primary-foreground hover:bg-primary-hover",
                )}
                aria-label={`${formatters.day.format(utcDate(day))}: ${items.length} aula(s)`}
              >
                {Number(day.slice(8))}
              </Link>
              {items.length > 0 && (
                <>
                  <p className="mt-1 px-1 text-[0.6875rem] font-bold text-muted-foreground sm:hidden">
                    {items.length}
                  </p>
                  <ul className="mt-1 hidden flex-col gap-0.5 sm:flex">
                    {items.slice(0, 3).map((lesson) => (
                      <li key={lesson.id}>
                        <Link
                          href={lessonPath(lesson.id)}
                          className={cn(
                            "block truncate rounded px-1 py-0.5 text-[0.6875rem] font-semibold hover:bg-muted",
                            lesson.status === "CANCELED" && "text-muted-foreground line-through",
                          )}
                        >
                          <span className="tabular-nums">
                            {formatTime(lesson.startsAt, timeZone)}
                          </span>{" "}
                          {lesson.title}
                        </Link>
                      </li>
                    ))}
                    {items.length > 3 && (
                      <li>
                        <Link
                          href={dayHref(day)}
                          className="px-1 text-[0.6875rem] font-bold text-muted-foreground hover:underline"
                        >
                          +{items.length - 3} mais
                        </Link>
                      </li>
                    )}
                  </ul>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
