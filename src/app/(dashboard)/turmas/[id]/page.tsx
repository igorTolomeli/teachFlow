import { CalendarDaysIcon, HistoryIcon, PencilIcon, UsersRoundIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ActionDialog } from "@/components/shared/action-dialog";
import { DetailList, DetailRow } from "@/components/shared/detail-list";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ClassStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { addDays, toLocalDate } from "@/lib/local-time";
import { editClassPath, studentPath } from "@/lib/routes";
import { SERVICE_FORMAT_LABELS } from "@/modules/catalog/catalog.labels";
import { getClass, listClassEnrollments } from "@/modules/classes/class.service";
import { getClassAttendanceByStudent } from "@/modules/lessons/attendance.service";
import { listPastClassLessons, listUpcomingLessons } from "@/modules/lessons/lesson.service";
import { formatPhone } from "@/modules/students/phone";
import { listStudents } from "@/modules/students/student.service";

import { LessonItem } from "../../_components/lesson-item";
import { orNotFound } from "../../_lib/not-found";
import {
  endEnrollmentAction,
  enrollStudentAction,
  generateLessonsAction,
  setClassStatusAction,
} from "../actions";
import { EndEnrollmentDialog, EnrollDialog } from "../class-dialogs";

export const metadata: Metadata = { title: "Turma" };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

function formatDateOnly(value: string) {
  return dateFormat.format(new Date(`${value}T00:00:00Z`));
}

export default async function ClassPage(props: PageProps<"/turmas/[id]">) {
  const { context } = await requireOrganizationContext();
  const { id } = await props.params;
  const item = await orNotFound(getClass(context, id));
  const timeZone = context.organization.timezone;
  const from = addDays(toLocalDate(new Date(), timeZone), -90);

  const [enrollments, upcoming, past, attendance, { students }] = await Promise.all([
    listClassEnrollments(context, item.id),
    listUpcomingLessons(context, { classId: item.id, days: 60, limit: 12 }),
    listPastClassLessons(context, item.id, 12),
    getClassAttendanceByStudent(context, item.id, { from }),
    listStudents(context, { status: "ACTIVE" }),
  ]);
  const active = enrollments.filter((enrollment) => enrollment.status === "ACTIVE");
  const ended = enrollments.filter((enrollment) => enrollment.status === "ENDED");
  const enrolledIds = new Set(active.map((enrollment) => enrollment.studentId));
  const candidates = students
    .filter((student) => !enrolledIds.has(student.id))
    .map((student) => ({
      id: student.id,
      label: `${student.name} · ${formatPhone(student.phone)}`,
    }));

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader eyebrow="Turma" title={item.name} description={item.scheduleLabel} />
        {item.status !== "ENDED" && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="icon" asChild>
              <Link href={editClassPath(item.id)} aria-label="Editar">
                <PencilIcon />
              </Link>
            </Button>
            {item.status === "ACTIVE" ? (
              <ActionDialog
                trigger={<Button variant="ghost">Pausar</Button>}
                title="Pausar turma?"
                description="As próximas aulas geradas e ainda não modificadas saem da agenda. As matrículas continuam ativas."
                submitLabel="Pausar turma"
                action={setClassStatusAction.bind(null, item.id, "INACTIVE")}
              />
            ) : (
              <ActionDialog
                trigger={<Button variant="secondary">Reativar</Button>}
                title="Reativar turma?"
                description="As próximas aulas voltam a ser geradas na agenda para os alunos matriculados."
                submitLabel="Reativar turma"
                submitVariant="secondary"
                action={setClassStatusAction.bind(null, item.id, "ACTIVE")}
              />
            )}
            <ActionDialog
              trigger={<Button variant="ghost">Encerrar</Button>}
              title="Encerrar turma?"
              description="As matrículas são encerradas e as próximas aulas saem da agenda. O histórico é mantido e a turma não pode ser reaberta."
              submitLabel="Encerrar turma"
              submitVariant="destructive"
              action={setClassStatusAction.bind(null, item.id, "ENDED")}
            />
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Informações</CardTitle>
          </CardHeader>
          <DetailList>
            <DetailRow label="Status">
              <ClassStatusBadge status={item.status} />
            </DetailRow>
            <DetailRow label="Modalidade">{item.modalityName}</DetailRow>
            <DetailRow label="Serviço">
              {item.serviceName} ({SERVICE_FORMAT_LABELS[item.serviceFormat].toLowerCase()})
            </DetailRow>
            <DetailRow label="Local">{item.locationName}</DetailRow>
            <DetailRow label="Professor">{item.teacherName}</DetailRow>
            <DetailRow label="Horários">
              {item.scheduleLabel} · {item.durationMinutes} min
            </DetailRow>
            <DetailRow label="Período">
              {formatDateOnly(item.startDate)}
              {item.endDate ? ` até ${formatDateOnly(item.endDate)}` : " · sem término"}
            </DetailRow>
            {item.description && <DetailRow label="Descrição">{item.description}</DetailRow>}
          </DetailList>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Vagas</CardTitle>
            <CardDescription>Capacidade de {item.capacity} aluno(s)</CardDescription>
          </CardHeader>
          <p className="text-metric">
            {item.spotsLeft}
            <span className="ml-2 text-caption font-bold text-muted-foreground">livre(s)</span>
          </p>
          <p className="text-caption text-muted-foreground">
            {item.enrolled} matriculado(s).
            {item.generatedUntil && ` Agenda gerada até ${formatDateOnly(item.generatedUntil)}.`}
          </p>
          {item.status === "ACTIVE" && (
            <ActionDialog
              trigger={
                <Button variant="outline" size="sm" className="self-start">
                  Gerar próximas aulas
                </Button>
              }
              title="Gerar próximas aulas"
              description="Cria as ocorrências que faltam dentro do horizonte da agenda. Aulas existentes não são duplicadas."
              submitLabel="Gerar aulas"
              action={generateLessonsAction.bind(null, item.id)}
            />
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Alunos matriculados</CardTitle>
            {item.status === "ACTIVE" && (
              <CardAction>
                <EnrollDialog
                  action={enrollStudentAction.bind(null, item.id)}
                  students={candidates}
                  spotsLeft={item.spotsLeft}
                />
              </CardAction>
            )}
          </CardHeader>
          {active.length === 0 ? (
            <EmptyState
              icon={UsersRoundIcon}
              title="Nenhum aluno matriculado"
              description="Matricule alunos para incluí-los automaticamente nas aulas da turma."
            />
          ) : (
            <ul className="divide-y divide-border">
              {active.map((enrollment) => (
                <li
                  key={enrollment.id}
                  className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={studentPath(enrollment.studentId)}
                      className="font-bold hover:underline"
                    >
                      {enrollment.studentName}
                    </Link>
                    <p className="text-caption text-muted-foreground tabular-nums">
                      {formatPhone(enrollment.studentPhone)} · desde{" "}
                      {formatDateOnly(enrollment.startDate)}
                    </p>
                  </div>
                  <EndEnrollmentDialog
                    action={endEnrollmentAction.bind(null, enrollment.id)}
                    studentName={enrollment.studentName}
                  />
                </li>
              ))}
            </ul>
          )}
          {ended.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-bold text-muted-foreground">
                Matrículas encerradas ({ended.length})
              </summary>
              <ul className="mt-2 divide-y divide-border">
                {ended.map((enrollment) => (
                  <li key={enrollment.id} className="py-2">
                    <Link
                      href={studentPath(enrollment.studentId)}
                      className="font-bold hover:underline"
                    >
                      {enrollment.studentName}
                    </Link>
                    <p className="text-caption text-muted-foreground">
                      {formatDateOnly(enrollment.startDate)}
                      {enrollment.endDate && ` até ${formatDateOnly(enrollment.endDate)}`}
                      {enrollment.endReason && ` · ${enrollment.endReason}`}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Frequência</CardTitle>
            <CardDescription>Últimos 90 dias</CardDescription>
          </CardHeader>
          {attendance.length === 0 ? (
            <p className="text-caption text-muted-foreground">Nenhuma presença registrada ainda.</p>
          ) : (
            <ul className="divide-y divide-border">
              {attendance.map((row) => (
                <li
                  key={row.studentId}
                  className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-bold">{row.name}</span>
                  <span className="text-caption text-muted-foreground tabular-nums">
                    {row.present}/{row.present + row.absent + row.excused}
                  </span>
                  <Badge variant={row.rate !== null && row.rate < 75 ? "warning" : "neutral"}>
                    {row.rate === null ? "—" : `${row.rate}%`}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="gap-2 lg:col-span-3">
          <CardHeader>
            <CardTitle>Próximas aulas</CardTitle>
          </CardHeader>
          {upcoming.length === 0 ? (
            <EmptyState
              icon={CalendarDaysIcon}
              title="Nenhuma aula agendada"
              description={
                item.status === "ACTIVE"
                  ? "Verifique o período da turma ou gere as próximas aulas."
                  : "Turmas pausadas ou encerradas não geram aulas."
              }
            />
          ) : (
            <ul className="-mx-2 divide-y divide-border">
              {upcoming.map((lesson) => (
                <LessonItem key={lesson.id} lesson={lesson} timeZone={timeZone} showDate />
              ))}
            </ul>
          )}
        </Card>

        {past.length > 0 && (
          <Card className="gap-2 lg:col-span-3">
            <CardHeader>
              <CardTitle>Aulas anteriores</CardTitle>
              <CardAction>
                <HistoryIcon className="size-5 text-muted-foreground" aria-hidden="true" />
              </CardAction>
            </CardHeader>
            <ul className="-mx-2 divide-y divide-border">
              {past.map((lesson) => (
                <LessonItem key={lesson.id} lesson={lesson} timeZone={timeZone} showDate />
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
