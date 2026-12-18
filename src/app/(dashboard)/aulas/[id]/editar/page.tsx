import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { formatMinuteOfDay, toLocalDate, toMinuteOfDay } from "@/lib/local-time";
import { lessonPath } from "@/lib/routes";
import { getLesson } from "@/modules/lessons/lesson.service";

import { orNotFound } from "../../../_lib/not-found";
import { loadScheduleOptions } from "../../../_lib/schedule-options";
import { updateLessonAction } from "../../actions";
import { LessonForm } from "../../lesson-form";

export const metadata: Metadata = { title: "Editar aula" };

export default async function EditLessonPage(props: PageProps<"/aulas/[id]/editar">) {
  const { context } = await requireOrganizationContext();
  const { id } = await props.params;
  const lesson = await orNotFound(getLesson(context, id));
  if (lesson.status !== "SCHEDULED") redirect(lessonPath(lesson.id));
  const timeZone = context.organization.timezone;
  const { locations, teachers } = await loadScheduleOptions(context);
  if (!locations.some((location) => location.id === lesson.locationId)) {
    locations.unshift({ id: lesson.locationId, name: `${lesson.locationName} (inativo)` });
  }

  return (
    <>
      <PageHeader
        eyebrow="Editar aula"
        title={lesson.title}
        description={
          lesson.classId
            ? "Remarcar esta aula não altera as demais aulas da turma."
            : "Remarque data, horário, local ou professor. Conflitos são verificados ao salvar."
        }
      />
      <Card className="max-w-3xl p-5 sm:p-6">
        <LessonForm
          action={updateLessonAction.bind(null, lesson.id)}
          locations={locations}
          teachers={teachers}
          initial={{
            format: lesson.format,
            locationId: lesson.locationId,
            teacherMembershipId: lesson.teacherMembershipId,
            date: toLocalDate(lesson.startsAt, timeZone),
            startTime: formatMinuteOfDay(toMinuteOfDay(lesson.startsAt, timeZone)),
            durationMinutes: Math.round(
              (lesson.endsAt.getTime() - lesson.startsAt.getTime()) / 60_000,
            ),
            capacity: lesson.capacity,
            title: lesson.customTitle,
            notes: lesson.notes,
          }}
          defaults={{
            teacherMembershipId: lesson.teacherMembershipId,
            date: toLocalDate(lesson.startsAt, timeZone),
          }}
          cancelHref={lessonPath(lesson.id)}
        />
      </Card>
    </>
  );
}
