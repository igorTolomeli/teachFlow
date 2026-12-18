import { PencilIcon, UsersRoundIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ActionDialog } from "@/components/shared/action-dialog";
import { DetailList, DetailRow } from "@/components/shared/detail-list";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { AttendanceBadge, LessonStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { formatDateTime, formatLongDate, formatTime } from "@/lib/dates";
import { addDays, toLocalDate } from "@/lib/local-time";
import { classPath, editLessonPath, lessonPath, studentPath } from "@/lib/routes";
import { listLocations } from "@/modules/catalog/catalog.service";
import { LESSON_KIND_LABELS } from "@/modules/lessons/lesson.labels";
import { findOpenSpots, getLesson } from "@/modules/lessons/lesson.service";
import { formatPhone } from "@/modules/students/phone";
import { listStudents } from "@/modules/students/student.service";

import { orNotFound } from "../../_lib/not-found";
import {
  addParticipantAction,
  cancelLessonAction,
  completeLessonAction,
  makeupLessonAction,
  moveParticipantAction,
  recordAttendanceAction,
  removeParticipantAction,
} from "../actions";
import {
  AddParticipantDialog,
  AttendanceForm,
  CancelLessonDialog,
  MakeupDialog,
  MoveParticipantDialog,
} from "../lesson-dialogs";

export const metadata: Metadata = { title: "Aula" };

export default async function LessonPage(props: PageProps<"/aulas/[id]">) {
  const { context } = await requireOrganizationContext();
  const { id } = await props.params;
  const lesson = await orNotFound(getLesson(context, id));
  const timeZone = context.organization.timezone;
  const scheduled = lesson.status === "SCHEDULED";
  const started = lesson.startsAt <= new Date();
  const booked = lesson.participants.filter((participant) => participant.status === "BOOKED");
  const canceledBookings = lesson.participants.filter(
    (participant) => participant.status === "CANCELED",
  );

  const [{ students }, openSpots, locations] = await Promise.all([
    scheduled && lesson.format === "GROUP"
      ? listStudents(context, { status: "ACTIVE" })
      : Promise.resolve({ students: [] }),
    scheduled
      ? findOpenSpots(context, { modalityId: lesson.modalityId, days: 30 })
      : Promise.resolve([]),
    lesson.status === "CANCELED"
      ? listLocations(context, { status: "ACTIVE" })
      : Promise.resolve([]),
  ]);
  const bookedIds = new Set(booked.map((participant) => participant.studentId));
  const addable = students
    .filter((student) => !bookedIds.has(student.id))
    .map((student) => ({
      value: student.id,
      label: `${student.name} · ${formatPhone(student.phone)}`,
    }));
  const moveTargets = openSpots
    .filter((spot) => spot.id !== lesson.id)
    .map((spot) => ({
      value: spot.id,
      label: `${formatDateTime(spot.startsAt, timeZone)} · ${spot.title} (${spot.spotsLeft} vaga(s))`,
    }));
  const makeupLocations = locations.map((location) => ({
    value: location.id,
    label: location.name,
  }));
  if (!makeupLocations.some((location) => location.value === lesson.locationId)) {
    makeupLocations.unshift({ value: lesson.locationId, label: lesson.locationName });
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          eyebrow={LESSON_KIND_LABELS[lesson.kind]}
          title={lesson.title}
          description={`${formatLongDate(lesson.startsAt, timeZone)} · ${formatTime(lesson.startsAt, timeZone)} às ${formatTime(lesson.endsAt, timeZone)}`}
        />
        <div className="flex flex-wrap gap-2">
          {scheduled && (
            <>
              <Button variant="outline" asChild>
                <Link href={editLessonPath(lesson.id)}>
                  <PencilIcon />
                  Remarcar
                </Link>
              </Button>
              {started && (
                <ActionDialog
                  trigger={<Button variant="secondary">Marcar realizada</Button>}
                  title="Marcar aula como realizada?"
                  description="A aula sai da lista de pendentes. A presença pode ser ajustada depois."
                  submitLabel="Marcar realizada"
                  submitVariant="secondary"
                  action={completeLessonAction.bind(null, lesson.id)}
                />
              )}
              <CancelLessonDialog
                action={cancelLessonAction.bind(null, lesson.id)}
                individual={lesson.format === "INDIVIDUAL"}
              />
            </>
          )}
          {lesson.status === "CANCELED" && (
            <MakeupDialog
              action={makeupLessonAction.bind(null, lesson.id)}
              locations={makeupLocations}
              defaults={{
                locationId: lesson.locationId,
                durationMinutes: Math.round(
                  (lesson.endsAt.getTime() - lesson.startsAt.getTime()) / 60_000,
                ),
                date: addDays(toLocalDate(new Date(), timeZone), 1),
              }}
            />
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Detalhes</CardTitle>
          </CardHeader>
          <DetailList>
            <DetailRow label="Status">
              <span className="flex flex-wrap gap-1.5">
                <LessonStatusBadge status={lesson.status} />
                {lesson.isMakeup && <Badge variant="highlight">Reposição</Badge>}
              </span>
            </DetailRow>
            <DetailRow label="Modalidade">{lesson.modalityName}</DetailRow>
            <DetailRow label="Serviço">{lesson.serviceName}</DetailRow>
            <DetailRow label="Local">{lesson.locationName}</DetailRow>
            <DetailRow label="Professor">{lesson.teacherName}</DetailRow>
            {lesson.classId && lesson.className && (
              <DetailRow label="Turma">
                <Link href={classPath(lesson.classId)} className="font-bold hover:underline">
                  {lesson.className}
                </Link>
              </DetailRow>
            )}
            <DetailRow label="Vagas">
              {lesson.booked}/{lesson.capacity}
              {lesson.format === "GROUP" && ` · ${lesson.spotsLeft} livre(s)`}
            </DetailRow>
            {lesson.makeupFor && (
              <DetailRow label="Repõe a aula de">
                <Link href={lessonPath(lesson.makeupFor.id)} className="font-bold hover:underline">
                  {formatDateTime(lesson.makeupFor.startsAt, timeZone)}
                </Link>
              </DetailRow>
            )}
            {lesson.status === "CANCELED" && (
              <DetailRow label="Cancelamento">
                {lesson.canceledAt ? formatDateTime(lesson.canceledAt, timeZone) : "—"}
                {lesson.cancelReason && ` · ${lesson.cancelReason}`}
              </DetailRow>
            )}
            {lesson.makeups.length > 0 && (
              <DetailRow label="Reposições">
                <span className="flex flex-col gap-1">
                  {lesson.makeups.map((makeup) => (
                    <Link
                      key={makeup.id}
                      href={lessonPath(makeup.id)}
                      className="font-bold hover:underline"
                    >
                      {formatDateTime(makeup.startsAt, timeZone)}
                    </Link>
                  ))}
                </span>
              </DetailRow>
            )}
            {lesson.notes && <DetailRow label="Observações">{lesson.notes}</DetailRow>}
          </DetailList>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{started && lesson.status !== "CANCELED" ? "Presença" : "Alunos"}</CardTitle>
            <CardDescription>
              {lesson.status === "CANCELED"
                ? "Aula cancelada: não recebe presença."
                : started
                  ? "Registre presente, ausente ou justificado para cada aluno."
                  : "A presença pode ser registrada a partir do início da aula."}
            </CardDescription>
            {scheduled && lesson.format === "GROUP" && (
              <CardAction>
                <AddParticipantDialog
                  action={addParticipantAction.bind(null, lesson.id)}
                  students={addable}
                  spotsLeft={lesson.spotsLeft}
                />
              </CardAction>
            )}
          </CardHeader>

          {booked.length === 0 ? (
            <EmptyState
              icon={UsersRoundIcon}
              title="Nenhum aluno nesta aula"
              description={
                scheduled && lesson.format === "GROUP"
                  ? "Adicione alunos às vagas disponíveis."
                  : "Não há alunos agendados."
              }
            />
          ) : started && lesson.status !== "CANCELED" ? (
            <AttendanceForm
              action={recordAttendanceAction.bind(null, lesson.id)}
              participants={booked.map((participant) => ({
                studentId: participant.studentId,
                studentName: participant.studentName,
                attendance: participant.attendance,
              }))}
            />
          ) : (
            <ul className="divide-y divide-border">
              {booked.map((participant) => (
                <li
                  key={participant.id}
                  className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={studentPath(participant.studentId)}
                      className="font-bold hover:underline"
                    >
                      {participant.studentName}
                    </Link>
                    <p className="text-caption text-muted-foreground tabular-nums">
                      {formatPhone(participant.studentPhone)}
                      {participant.enrollmentId && " · matriculado na turma"}
                    </p>
                  </div>
                  {participant.attendance && <AttendanceBadge status={participant.attendance} />}
                  {scheduled && lesson.format === "GROUP" && participant.attendance === null && (
                    <div className="flex gap-1">
                      <MoveParticipantDialog
                        action={moveParticipantAction.bind(null, lesson.id, participant.studentId)}
                        studentName={participant.studentName}
                        lessons={moveTargets}
                      />
                      <ActionDialog
                        trigger={
                          <Button variant="ghost" size="sm">
                            Remover
                          </Button>
                        }
                        title={`Remover ${participant.studentName} desta aula?`}
                        description="A vaga é liberada. A matrícula na turma, se houver, continua ativa."
                        submitLabel="Remover"
                        submitVariant="destructive"
                        action={removeParticipantAction.bind(
                          null,
                          lesson.id,
                          participant.studentId,
                        )}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canceledBookings.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-bold text-muted-foreground">
                Vagas canceladas ({canceledBookings.length})
              </summary>
              <ul className="mt-2 flex flex-col gap-1">
                {canceledBookings.map((participant) => (
                  <li key={participant.id}>
                    <Link href={studentPath(participant.studentId)} className="hover:underline">
                      {participant.studentName}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>
      </div>
    </>
  );
}
