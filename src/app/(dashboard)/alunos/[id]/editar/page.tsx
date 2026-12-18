import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { studentPath } from "@/lib/routes";
import { formatPhone } from "@/modules/students/phone";
import { getStudent } from "@/modules/students/student.service";

import { orNotFound } from "../../../_lib/not-found";
import { updateStudentAction } from "../../actions";
import { StudentForm } from "../../student-form";

export const metadata: Metadata = { title: "Editar aluno" };

export default async function EditStudentPage(props: PageProps<"/alunos/[id]/editar">) {
  const { context } = await requireOrganizationContext();
  const { id } = await props.params;
  const student = await orNotFound(getStudent(context, id));

  return (
    <>
      <PageHeader eyebrow="Editar aluno" title={student.name} />
      <Card className="max-w-2xl p-5 sm:p-6">
        <StudentForm
          action={updateStudentAction.bind(null, student.id)}
          student={{ ...student, phone: formatPhone(student.phone) }}
          cancelHref={studentPath(student.id)}
        />
      </Card>
    </>
  );
}
