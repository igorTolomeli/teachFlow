import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { isLocalDate, toLocalDate } from "@/lib/local-time";
import { routes } from "@/lib/routes";
import { formatPhone } from "@/modules/students/phone";
import { listStudents } from "@/modules/students/student.service";

import { SetupRequired } from "../../_components/setup-required";
import { loadScheduleOptions } from "../../_lib/schedule-options";
import { createLessonAction } from "../actions";
import { LessonForm } from "../lesson-form";

export const metadata: Metadata = { title: "Nova aula" };

export default async function NewLessonPage(props: PageProps<"/aulas/nova">) {
  const { context } = await requireOrganizationContext();
  const params = await props.searchParams;
  const requestedDate = typeof params.data === "string" ? params.data : "";
  const requestedStudent = typeof params.aluno === "string" ? params.aluno : undefined;
  const [options, { students }] = await Promise.all([
    loadScheduleOptions(context),
    listStudents(context, { status: "ACTIVE" }),
  ]);
  const ready = options.services.length > 0 && options.locations.length > 0;

  return (
    <>
      <PageHeader
        eyebrow="Aulas"
        title="Nova aula"
        description="Aula avulsa, individual ou coletiva. Para horários fixos semanais, crie uma turma."
      />
      {ready ? (
        <Card className="max-w-3xl p-5 sm:p-6">
          <LessonForm
            action={createLessonAction}
            {...options}
            students={students.map((student) => ({
              id: student.id,
              name: student.name,
              phone: formatPhone(student.phone),
            }))}
            defaults={{
              teacherMembershipId: context.membershipId,
              date: isLocalDate(requestedDate)
                ? requestedDate
                : toLocalDate(new Date(), context.organization.timezone),
              studentId: students.some((student) => student.id === requestedStudent)
                ? requestedStudent
                : undefined,
            }}
            cancelHref={routes.lessons}
          />
        </Card>
      ) : (
        <SetupRequired services={options.services.length} locations={options.locations.length} />
      )}
    </>
  );
}
