import {
  BanIcon,
  CalendarDaysIcon,
  CalendarPlusIcon,
  HistoryIcon,
  PencilIcon,
  RotateCcwIcon,
  UsersRoundIcon,
  WalletIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ActionDialog } from "@/components/shared/action-dialog";
import { DetailList, DetailRow } from "@/components/shared/detail-list";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import {
  ActiveStatusBadge,
  AttendanceBadge,
  ChargeStatusBadge,
  ClassStatusBadge,
} from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { addDays, toLocalDate } from "@/lib/local-time";
import { formatCents } from "@/lib/money";
import { chargePath, classPath, editStudentPath, routes } from "@/lib/routes";
import { listStudentEnrollments } from "@/modules/classes/class.service";
import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/modules/financial/financial.labels";
import { getStudentFinancialSummary } from "@/modules/financial/financial.service";
import { getAttendanceSummary } from "@/modules/lessons/attendance.service";
import { listStudentLessons, listUpcomingLessons } from "@/modules/lessons/lesson.service";
import { formatPhone } from "@/modules/students/phone";
import { getStudent } from "@/modules/students/student.service";

import { LessonItem } from "../../_components/lesson-item";
import { orNotFound } from "../../_lib/not-found";
import { deactivateStudentAction, reactivateStudentAction } from "../actions";

export const metadata: Metadata = { title: "Aluno" };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

function formatDateOnly(value: string) {
  return dateFormat.format(new Date(`${value}T00:00:00Z`));
}

export default async function StudentPage(props: PageProps<"/alunos/[id]">) {
  const { context } = await requireOrganizationContext();
  const { id } = await props.params;
  const student = await orNotFound(getStudent(context, id));
  const timeZone = context.organization.timezone;
  const from = addDays(toLocalDate(new Date(), timeZone), -90);

  const [enrollments, upcoming, past, frequency, finance] = await Promise.all([
    listStudentEnrollments(context, student.id),
    listUpcomingLessons(context, { studentId: student.id, limit: 10 }),
    listStudentLessons(context, student.id, { limit: 30, before: new Date() }),
    getAttendanceSummary(context, { studentId: student.id, from }),
    getStudentFinancialSummary(context, student.id),
  ]);
  const active = student.status === "ACTIVE";

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader eyebrow="Aluno" title={student.name} description={formatPhone(student.phone)} />
        <div className="flex flex-wrap gap-2">
          {active && (
            <Button asChild>
              <Link href={`${routes.newLesson}?aluno=${student.id}`}>
                <CalendarPlusIcon />
                Agendar aula
              </Link>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href={`${routes.newCharge}?aluno=${student.id}`}>
              <WalletIcon />
              Nova cobrança
            </Link>
          </Button>
          <Button variant="outline" size="icon" asChild>
            <Link href={editStudentPath(student.id)} aria-label="Editar">
              <PencilIcon />
            </Link>
          </Button>
          <ActionDialog
            trigger={
              <Button
                variant={active ? "ghost" : "secondary"}
                size="icon"
                aria-label={active ? "Desativar" : "Reativar"}
              >
                {active ? <BanIcon /> : <RotateCcwIcon />}
              </Button>
            }
            title={active ? `Desativar ${student.name}?` : `Reativar ${student.name}?`}
            description={
              active
                ? "As matrículas ativas serão encerradas e as vagas em aulas futuras liberadas. O histórico de aulas e presença é mantido."
                : "O aluno volta a poder ser matriculado e agendado. Matrículas antigas não são reabertas."
            }
            submitLabel={active ? "Desativar aluno" : "Reativar aluno"}
            submitVariant={active ? "destructive" : "secondary"}
            action={(active ? deactivateStudentAction : reactivateStudentAction).bind(
              null,
              student.id,
            )}
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Dados</CardTitle>
          </CardHeader>
          <DetailList>
            <DetailRow label="Status">
              <ActiveStatusBadge status={student.status} />
            </DetailRow>
            <DetailRow label="Telefone">{formatPhone(student.phone)}</DetailRow>
            <DetailRow label="E-mail">{student.email ?? "—"}</DetailRow>
            <DetailRow label="Nascimento">
              {student.birthDate ? formatDateOnly(student.birthDate) : "—"}
            </DetailRow>
            <DetailRow label="Observações">{student.notes ?? "—"}</DetailRow>
          </DetailList>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Frequência</CardTitle>
            <CardDescription>Últimos 90 dias</CardDescription>
          </CardHeader>
          <p className="text-metric">{frequency.rate === null ? "—" : `${frequency.rate}%`}</p>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Presenças", frequency.present],
              ["Ausências", frequency.absent],
              ["Justificadas", frequency.excused],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-muted px-2 py-2.5">
                <dt className="truncate text-[0.6875rem] font-bold text-muted-foreground">
                  {label}
                </dt>
                <dd className="mt-0.5 text-subtitle tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {frequency.unrecorded > 0 && (
            <p className="text-caption text-muted-foreground">
              {frequency.unrecorded} aula(s) sem presença registrada.
            </p>
          )}
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Financeiro</CardTitle>
            <CardDescription>Cobranças, pagamentos e saldo deste aluno.</CardDescription>
            <CardAction>
              <Button variant="outline" size="sm" asChild>
                <Link href={`${routes.finance}?aluno=${student.id}`}>Ver cobranças</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Cobranças", String(finance.chargeCount)],
              ["Pago", formatCents(finance.paidCents)],
              ["Saldo", formatCents(finance.remainingCents)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-muted px-2 py-2.5">
                <dt className="truncate text-[0.6875rem] font-bold text-muted-foreground">
                  {label}
                </dt>
                <dd className="mt-0.5 text-subtitle tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {finance.limited && (
            <p className="text-caption text-muted-foreground">
              Mostrando as primeiras cobranças deste aluno.
            </p>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-bold">Em aberto ({finance.openCharges.length})</h3>
              {finance.openCharges.length === 0 ? (
                <p className="text-caption text-muted-foreground">Nenhuma cobrança em aberto.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {finance.openCharges.map((charge) => (
                    <li key={charge.id} className="flex flex-wrap items-center gap-2 py-2">
                      <div className="min-w-0 flex-1">
                        <Link href={chargePath(charge.id)} className="font-bold hover:underline">
                          {charge.description}
                        </Link>
                        <p className="text-caption text-muted-foreground tabular-nums">
                          Saldo {formatCents(charge.remainingCents)} · Vence{" "}
                          {formatDateOnly(charge.dueDate)}
                        </p>
                      </div>
                      <ChargeStatusBadge status={charge.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-sm font-bold">Vencidas ({finance.overdueCharges.length})</h3>
              {finance.overdueCharges.length === 0 ? (
                <p className="text-caption text-muted-foreground">Nenhuma cobrança vencida.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {finance.overdueCharges.map((charge) => (
                    <li key={charge.id} className="flex flex-wrap items-center gap-2 py-2">
                      <div className="min-w-0 flex-1">
                        <Link href={chargePath(charge.id)} className="font-bold hover:underline">
                          {charge.description}
                        </Link>
                        <p className="text-caption text-muted-foreground tabular-nums">
                          Saldo {formatCents(charge.remainingCents)} · Venceu{" "}
                          {formatDateOnly(charge.dueDate)}
                        </p>
                      </div>
                      <ChargeStatusBadge status={charge.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-bold">Histórico de pagamentos</h3>
            {finance.payments.length === 0 ? (
              <EmptyState
                icon={WalletIcon}
                title="Nenhum pagamento"
                description="Os pagamentos das cobranças deste aluno aparecem aqui."
              />
            ) : (
              <ul className="divide-y divide-border">
                {finance.payments.map((payment) => (
                  <li key={payment.id} className="flex flex-wrap items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={chargePath(payment.chargeId)}
                        className="font-bold hover:underline"
                      >
                        {formatCents(payment.amountCents)} · {payment.chargeDescription}
                      </Link>
                      <p className="text-caption text-muted-foreground">
                        {formatDateOnly(payment.paidOn)} · {PAYMENT_METHOD_LABELS[payment.method]}
                        {payment.status === "VOIDED" && payment.voidReason
                          ? ` · ${payment.voidReason}`
                          : ""}
                      </p>
                    </div>
                    <Badge variant={payment.status === "VOIDED" ? "neutral" : "success"}>
                      {PAYMENT_STATUS_LABELS[payment.status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Turmas</CardTitle>
            <CardDescription>Matrículas atuais e anteriores.</CardDescription>
          </CardHeader>
          {enrollments.length === 0 ? (
            <EmptyState
              icon={UsersRoundIcon}
              title="Sem matrículas"
              description="Matricule o aluno pela página da turma."
            />
          ) : (
            <ul className="divide-y divide-border">
              {enrollments.map((enrollment) => (
                <li
                  key={enrollment.id}
                  className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={classPath(enrollment.classId)}
                      className="font-bold hover:underline"
                    >
                      {enrollment.className}
                    </Link>
                    <p className="text-caption text-muted-foreground">
                      Desde {formatDateOnly(enrollment.startDate)}
                      {enrollment.endDate && ` até ${formatDateOnly(enrollment.endDate)}`}
                      {enrollment.endReason && ` · ${enrollment.endReason}`}
                    </p>
                  </div>
                  {enrollment.status === "ACTIVE" ? (
                    <ClassStatusBadge status={enrollment.classStatus} />
                  ) : (
                    <Badge variant="neutral">Matrícula encerrada</Badge>
                  )}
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
              description="As aulas das turmas e os agendamentos individuais aparecem aqui."
            />
          ) : (
            <ul className="-mx-2 divide-y divide-border">
              {upcoming.map((lesson) => (
                <LessonItem key={lesson.id} lesson={lesson} timeZone={timeZone} showDate />
              ))}
            </ul>
          )}
        </Card>

        <Card className="gap-2 lg:col-span-3">
          <CardHeader>
            <CardTitle>Histórico de aulas</CardTitle>
            <CardDescription>Últimas aulas e presença registrada.</CardDescription>
            <CardAction>
              <HistoryIcon className="size-5 text-muted-foreground" aria-hidden="true" />
            </CardAction>
          </CardHeader>
          {past.length === 0 ? (
            <p className="text-caption text-muted-foreground">Nenhuma aula realizada ainda.</p>
          ) : (
            <ul className="-mx-2 divide-y divide-border">
              {past.map((item) => (
                <LessonItem
                  key={item.lesson.id}
                  lesson={item.lesson}
                  timeZone={timeZone}
                  showDate
                  trailing={
                    item.participationStatus === "CANCELED" ? (
                      <Badge variant="neutral">Vaga cancelada</Badge>
                    ) : item.lesson.status === "CANCELED" ? undefined : (
                      <AttendanceBadge status={item.attendance} />
                    )
                  }
                />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
