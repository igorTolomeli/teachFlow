import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { LESSON_STATUSES } from "@/modules/lessons/lesson.schemas";
import { listLessons, type LessonSummary } from "@/modules/lessons/lesson.service";

import { AgendaFilters, AgendaInlineFilters } from "./agenda-filters";
import { AgendaLesson } from "./agenda-lesson";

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
  weekday: new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" }),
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

  const weekFrom = startOfWeek(date);
  const weekTo = addDays(weekFrom, 6);
  const fetchRange = view === "mes" ? range(view, date) : { from: weekFrom, to: weekTo };
  const lessons = await listLessons(context, {
    from: fetchRange.from,
    to: fetchRange.to,
    modalityId,
    locationId,
    status,
  });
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
  const { from, to } = range(view, date);
  const days = Array.from(
    { length: (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 },
    (_, index) => addDays(from, index),
  );
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekFrom, index));
  const dayLessons = byDay.get(date) ?? [];
  const weekLessons = weekDays.flatMap((day) => byDay.get(day) ?? []);
  const weekDaysWithLessons = weekDays.filter((day) => (byDay.get(day) ?? []).length > 0);

  const filterOptions = {
    view,
    date,
    modalityId,
    locationId,
    status,
    modalities: modalities.map((item) => ({ id: item.id, name: item.name })),
    locations: locations.map((item) => ({ id: item.id, name: item.name })),
  };

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3 lg:mb-5">
        <div className="min-w-0">
          <h1 className="text-title lg:text-display">Aulas</h1>
          <p className="hidden text-caption text-muted-foreground sm:block">
            Agenda de aulas individuais, coletivas e das turmas.
          </p>
        </div>
        <Button size="sm" className="lg:h-11 lg:px-5 lg:text-[0.9375rem]" asChild>
          <Link href={`${routes.newLesson}?data=${date < today ? today : date}`}>
            <PlusIcon />
            Nova aula
          </Link>
        </Button>
      </div>

      <div className="mb-3 flex flex-col gap-2">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" asChild>
              <Link href={href({ date: shift(view, date, -1) })} aria-label="Período anterior">
                <ChevronLeftIcon />
              </Link>
            </Button>
            <Button variant="outline" size="icon-sm" asChild>
              <Link href={href({ date: shift(view, date, 1) })} aria-label="Próximo período">
                <ChevronRightIcon />
              </Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link href={href({ date: today })}>Hoje</Link>
            </Button>
            <div className="ml-auto md:hidden">
              <AgendaFilters {...filterOptions} />
            </div>
          </div>
          <h2 className="min-w-0 text-sm font-bold first-letter:uppercase sm:text-subtitle md:flex-1 md:truncate">
            {heading(view, date, from, to)}
          </h2>
          <nav
            aria-label="Visualização"
            className="flex gap-1 rounded-lg bg-muted p-1 md:w-fit md:shrink-0"
          >
            {VIEWS.map((option) => (
              <Link
                key={option.value}
                href={href({ view: option.value })}
                aria-current={option.value === view ? "page" : undefined}
                className={cn(
                  "flex-1 rounded-md px-3 py-1.5 text-center text-sm font-bold text-muted-foreground transition-colors lg:flex-none lg:px-4 lg:py-2",
                  option.value === view && "bg-card text-foreground shadow-xs",
                )}
              >
                {option.label}
              </Link>
            ))}
          </nav>
          <div className="hidden md:block lg:hidden">
            <AgendaFilters {...filterOptions} />
          </div>
        </div>
        <AgendaInlineFilters {...filterOptions} />
        {view !== "mes" && (
          <nav
            aria-label="Dias da semana"
            className={cn(
              "mx-auto grid w-full max-w-md grid-cols-7 gap-1",
              view === "semana" && "md:hidden",
              view === "dia" && "md:max-w-none",
            )}
          >
            {weekDays.map((day) => {
              const count = (byDay.get(day) ?? []).length;
              const selected = day === date;
              return (
                <Link
                  key={day}
                  href={href({ date: day })}
                  aria-current={selected ? "date" : undefined}
                  aria-label={`${formatters.day.format(utcDate(day))}${count > 0 ? `, ${count} aula(s)` : ""}`}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center rounded-lg py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                    selected ? "bg-brand-navy text-white" : "text-foreground hover:bg-muted",
                    day === today && !selected && "ring-1 ring-primary",
                  )}
                >
                  <span
                    className={cn(
                      "text-[0.625rem] font-bold uppercase",
                      selected ? "text-white/80" : "text-muted-foreground",
                    )}
                  >
                    {formatters.weekday.format(utcDate(day)).replace(".", "")}
                  </span>
                  <span className="text-sm font-extrabold tabular-nums">
                    {Number(day.slice(8))}
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 size-1.5 rounded-full",
                      count > 0 ? "bg-brand-lime" : "bg-transparent",
                    )}
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      {view === "mes" ? (
        <MonthGrid
          days={days}
          month={date.slice(0, 7)}
          today={today}
          byDay={byDay}
          timeZone={timeZone}
          dayHref={(day) => href({ view: "dia", date: day })}
        />
      ) : (view === "dia" ? dayLessons : weekLessons).length === 0 ? (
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
        <ul className="flex w-full flex-col gap-2">
          {dayLessons.map((lesson) => (
            <AgendaLesson key={lesson.id} lesson={lesson} timeZone={timeZone} />
          ))}
        </ul>
      ) : (
        <>
          <div className="flex flex-col gap-4 md:hidden">
            {weekDaysWithLessons.map((day) => {
              const items = byDay.get(day) ?? [];
              return (
                <section key={day} aria-labelledby={`dia-${day}`}>
                  <Link
                    id={`dia-${day}`}
                    href={href({ view: "dia", date: day })}
                    className="mb-1.5 flex items-baseline justify-between px-1 text-sm font-bold capitalize hover:underline"
                  >
                    {formatters.dayShort.format(utcDate(day))}
                    <span className="text-caption font-semibold text-muted-foreground normal-case">
                      {items.length} aula(s)
                    </span>
                  </Link>
                  <ul className="flex flex-col gap-2">
                    {items.map((lesson) => (
                      <AgendaLesson key={lesson.id} lesson={lesson} timeZone={timeZone} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          <div className="hidden md:grid md:grid-cols-7 md:gap-2">
            {weekDays.map((day) => {
              const items = byDay.get(day) ?? [];
              const selected = day === date;
              return (
                <section
                  key={day}
                  aria-labelledby={`coluna-${day}`}
                  className={cn(
                    "min-w-0 rounded-xl bg-card p-2",
                    selected && "ring-2 ring-primary",
                    day === today && !selected && "ring-1 ring-primary/50",
                  )}
                >
                  <Link
                    id={`coluna-${day}`}
                    href={href({ view: "dia", date: day })}
                    className="mb-2 flex items-baseline justify-between gap-1 px-0.5 text-xs font-bold uppercase hover:underline"
                  >
                    <span>
                      {formatters.weekday.format(utcDate(day)).replace(".", "")}{" "}
                      <span className="tabular-nums">{Number(day.slice(8))}</span>
                    </span>
                    <span className="text-[0.6875rem] font-semibold text-muted-foreground normal-case">
                      {items.length === 0 ? "—" : items.length}
                    </span>
                  </Link>
                  {items.length === 0 ? (
                    <p className="px-0.5 text-[0.6875rem] text-muted-foreground">Sem aulas</p>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {items.map((lesson) => (
                        <AgendaLesson
                          key={lesson.id}
                          lesson={lesson}
                          timeZone={timeZone}
                          variant="column"
                        />
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </>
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
