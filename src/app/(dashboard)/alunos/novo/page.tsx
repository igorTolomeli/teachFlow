import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { routes } from "@/lib/routes";

import { createStudentAction } from "../actions";
import { StudentForm } from "../student-form";

export const metadata: Metadata = { title: "Novo aluno" };

export default function NewStudentPage() {
  return (
    <>
      <PageHeader
        title="Novo aluno"
        description="O telefone identifica o aluno na organização e será usado no WhatsApp."
      />
      <Card className="max-w-2xl p-5 sm:p-6">
        <StudentForm action={createStudentAction} cancelHref={routes.students} />
      </Card>
    </>
  );
}
