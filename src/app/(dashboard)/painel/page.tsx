import { cn } from "cn";
import {
  CalendarClockIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronRightIcon,
  WalletIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireOrganizationContext } from "@/lib/auth/session";
import { formatLongDate, formatShortDate, formatTime, greetingFor } from "@/lib/dates";
import { addDays, addMonths, localDaysRange, startOfMonth, toLocalDate } from "@/lib/local-time";
import { formatCents } from "@/lib/money";
import { lessonPath, routes } from "@/lib/routes";
import { listLocations, listServices } from "@/modules/catalog/catalog.service";
import { countClassesByStatus } from "@/modules/classes/class.service";
import { getFinancialOverview } from "@/modules/financial/financial.service";
import { countLessons, listLessons, listUpcomingLessons } from "@/modules/lessons/lesson.service";
import { timeZoneLabel } from "@/modules/organizations/organization.labels";
import { countStudentsByStatus } from "@/modules/students/student.service";

import { LessonItem } from "../_components/lesson-item";

export const metadata: Metadata = { title: "Início" };

export default async function DashboardPage() {
  const { session, context } = await requireOrganizationContext();
  const { organization } = context;
  const now = new Date();
  const firstName = session.user.name.split(" ")[0];
  const today = toLocalDate(now, organization.timezone);
  const monthStart = startOfMonth(today);
  const month = localDaysRange(
    monthStart,
    addDays(addMonths(monthStart, 1), -1),
    organization.timezone,
  );

  const [
    upcoming,
    todayLessons,
    activeStudents,
    activeClasses,
    completedThisMonth,
    services,
    locations,
    finance,
  ] = await Promise.all([
    listUpcomingLessons(context, { limit: 1, days: 60 }),
    listLessons(context, { from: today, to: today }),
    countStudentsByStatus(context, "ACTIVE"),
    countClassesByStatus(context, "ACTIVE"),
    countLessons(context, { ...month, status: "COMPLETED" }),
    listServices(context, { status: "ACTIVE" }),
    listLocations(context, { status: "ACTIVE" }),
    getFinancialOverview(context, { preset: "mes" }),
  ]);
  const nextLesson = upcoming[0];
  const lessonIndicators = [
    { label: "Agendados", value: nextLesson ? String(nextLesson.booked) : null },
    {
      label: "Vagas livres",
      value: nextLesson
        ? nextLesson.format === "GROUP"
          ? String(nextLesson.spotsLeft)
          : "0"
        : null,
    },
    { label: "Lista de espera", value: null },
  ];

  const steps = [
    { label: "Conta criada", detail: session.user.email, done: true },
    {
      label: "Organização configurada",
      detail: `${organization.name} · ${timeZoneLabel(organization.timezone)}`,
      done: true,
    },
    {
      label: "Cadastrar modalidades, serviços e locais",
      detail: "O que você ensina, duração, preço e onde as aulas acontecem",
      done: services.length > 0 && locations.length > 0,
      href: routes.catalog,
    },
    {
      label: "Cadastrar turmas e horários",
      detail: "Capacidade, local e dias da semana",
      done: activeClasses > 0,
      href: routes.newClass,
    },
    {
      label: "Cadastrar alunos",
      detail: "Nome, telefone e turmas de cada aluno",
      done: activeStudents > 0,
      href: routes.newStudent,
    },
    {
      label: "Conectar o WhatsApp",
      detail: "Enquetes de presença nos grupos das turmas",
      done: false,
    },
  ];
  const completed = steps.filter((step) => step.done).length;

  return (
    <>
      <PageHeader
        eyebrow={formatLongDate(now, organization.timezone)}
        title={`${greetingFor(now, organization.timezone)}, ${firstName}`}
        description={`Resumo da operação de ${organization.name}.`}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section
          aria-labelledby="next-lesson-title"
          className="relative overflow-hidden rounded-xl bg-brand-navy p-5 text-white sm:p-6 lg:col-span-2"
        >
          <p id="next-lesson-title" className="text-overline text-brand-lime">
            Próxima aula
          </p>
          <div className="mt-5 flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-white/8 text-brand-lime">
              <CalendarClockIcon className="size-6" aria-hidden="true" />
            </span>
            {nextLesson ? (
              <Link href={lessonPath(nextLesson.id)} className="group min-w-0 flex-1 outline-none">
                <h2 className="flex items-center gap-2 text-subtitle">
                  <span className="truncate group-hover:underline">{nextLesson.title}</span>
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-brand-lime"
                    aria-hidden="true"
                  />
                </h2>
                <p className="mt-1 text-caption text-sidebar-foreground">
                  {formatShortDate(nextLesson.startsAt, organization.timezone)} ·{" "}
                  {formatTime(nextLesson.startsAt, organization.timezone)} às{" "}
                  {formatTime(nextLesson.endsAt, organization.timezone)} · {nextLesson.locationName}{" "}
                  · {nextLesson.teacherName}
                </p>
              </Link>
            ) : (
              <div className="min-w-0">
                <h2 className="text-subtitle">Nenhuma aula agendada</h2>
                <p className="mt-1 text-caption text-sidebar-foreground">
                  Assim que suas turmas e horários forem cadastrados, a próxima aula aparece aqui
                  com as confirmações em tempo real.
                </p>
              </div>
            )}
          </div>
          <dl className="mt-6 grid grid-cols-3 gap-2">
            {lessonIndicators.map((indicator) => (
              <div key={indicator.label} className="min-w-0 rounded-lg bg-white/6 px-3 py-3">
                <dt className="truncate text-[0.6875rem] font-bold text-sidebar-foreground">
                  {indicator.label}
                </dt>
                <dd
                  className={cn(
                    "mt-1 text-[1.5rem] leading-none font-extrabold tabular-nums",
                    indicator.value === null ? "text-white/35" : "text-white",
                  )}
                >
                  {indicator.value ?? "—"}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          aria-labelledby="payments-title"
          className="flex flex-col rounded-xl border border-border bg-card p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <p id="payments-title" className="text-overline text-muted-foreground">
              Mensalidades
            </p>
            <WalletIcon className="size-5 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="mt-4 text-metric tabular-nums">{formatCents(finance.receivedCents)}</p>
          <p className="mt-1 text-caption text-muted-foreground">Recebido neste mês</p>
          <dl className="mt-4 grid grid-cols-2 gap-2">
            {[
              ["Em aberto", formatCents(finance.openCents)],
              ["Vencido", formatCents(finance.overdueCents)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-muted px-3 py-3">
                <dt className="truncate text-[0.6875rem] font-bold text-muted-foreground">
                  {label}
                </dt>
                <dd className="mt-1 text-sm font-extrabold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <Button
            variant="outline"
            size="sm"
            className="mt-4 self-start lg:h-12 lg:w-full lg:self-center lg:px-6 lg:text-base"
            asChild
          >
            <Link href={routes.finance}>Ver financeiro</Link>
          </Button>
        </section>
      </div>

      <section
        aria-labelledby="today-title"
        className="mt-4 rounded-xl border border-border bg-card p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="today-title" className="text-subtitle">
              Hoje
            </h2>
            <p className="text-caption text-muted-foreground">
              {todayLessons.length === 0
                ? "Nenhuma aula hoje"
                : `${todayLessons.length} aula(s) na agenda`}
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href={routes.lessons}>Ver agenda</Link>
          </Button>
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-2">
          {[
            { label: "Alunos ativos", value: activeStudents, href: routes.students },
            { label: "Turmas ativas", value: activeClasses, href: routes.classes },
            { label: "Aulas realizadas no mês", value: completedThisMonth, href: routes.lessons },
          ].map((stat) => (
            <div key={stat.label} className="min-w-0 rounded-lg bg-muted px-3 py-3">
              <dt className="truncate text-[0.6875rem] font-bold text-muted-foreground">
                <Link href={stat.href} className="hover:underline">
                  {stat.label}
                </Link>
              </dt>
              <dd className="mt-1 text-[1.5rem] leading-none font-extrabold tabular-nums">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
        {todayLessons.length > 0 ? (
          <ul className="-mx-2 mt-4 divide-y divide-border">
            {todayLessons.map((lesson) => (
              <LessonItem key={lesson.id} lesson={lesson} timeZone={organization.timezone} />
            ))}
          </ul>
        ) : (
          <div className="mt-4">
            <EmptyState
              icon={CalendarDaysIcon}
              title="Agenda livre hoje"
              description="As aulas das turmas e os agendamentos avulsos do dia aparecem aqui."
            />
          </div>
        )}
      </section>

      <section
        aria-labelledby="setup-title"
        className="mt-4 rounded-xl border border-border bg-card p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="setup-title" className="text-subtitle">
              Primeiros passos
            </h2>
            <p className="text-caption text-muted-foreground">
              {completed} de {steps.length} concluídos
            </p>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-muted sm:w-48"
            role="progressbar"
            aria-label="Progresso da configuração"
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={completed}
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(completed / steps.length) * 100}%` }}
            />
          </div>
        </div>

        <ol className="mt-5 divide-y divide-border">
          {steps.map((step, index) => (
            <li key={step.label} className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold",
                  step.done
                    ? "bg-primary text-primary-foreground"
                    : "border border-border text-muted-foreground",
                )}
                aria-hidden="true"
              >
                {step.done ? <CheckIcon className="size-4" strokeWidth={3} /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("font-bold", !step.done && "text-foreground/80")}>
                  {step.label}
                  <span className="sr-only">
                    {step.done ? " (concluído)" : step.href ? " (pendente)" : " (em breve)"}
                  </span>
                </p>
                <p className="truncate text-caption text-muted-foreground">{step.detail}</p>
              </div>
              {!step.done &&
                (step.href ? (
                  <Button variant="outline" size="sm" className="shrink-0" asChild>
                    <Link href={step.href}>Começar</Link>
                  </Button>
                ) : (
                  <Badge variant="neutral" className="shrink-0">
                    Em breve
                  </Badge>
                ))}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
