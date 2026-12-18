import { ContactRoundIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { addDays, toLocalDate } from "@/lib/local-time";
import { routes } from "@/lib/routes";
import { isUuid } from "@/lib/validation";
import { listServices } from "@/modules/catalog/catalog.service";
import { listClasses } from "@/modules/classes/class.service";
import { listLessons } from "@/modules/lessons/lesson.service";
import { formatPhone } from "@/modules/students/phone";
import { listStudents } from "@/modules/students/student.service";

import { createChargeAction } from "../actions";
import { ChargeForm } from "../charge-form";

export const metadata: Metadata = { title: "Nova cobrança" };

export default async function NewChargePage(props: PageProps<"/financeiro/nova">) {
  const { context } = await requireOrganizationContext();
  const params = await props.searchParams;
  const requestedStudent = typeof params.aluno === "string" ? params.aluno : "";
  const defaultStudentId = isUuid(requestedStudent) ? requestedStudent : undefined;
  const timeZone = context.organization.timezone;
  const today = toLocalDate(new Date(), timeZone);

  const [{ students }, services, classes, lessons] = await Promise.all([
    listStudents(context, { status: "ALL" }),
    listServices(context, { status: "ACTIVE" }),
    listClasses(context),
    listLessons(context, { from: addDays(today, -30), to: addDays(today, 30) }),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="Financeiro"
        title="Nova cobrança"
        description="O valor é informado em reais e gravado em centavos pelo servidor."
      />
      {students.length === 0 ? (
        <EmptyState
          icon={ContactRoundIcon}
          title="Cadastre um aluno primeiro"
          description="A cobrança precisa estar vinculada a um aluno da organização."
          action={
            <Button asChild>
              <Link href={routes.newStudent}>Cadastrar aluno</Link>
            </Button>
          }
        />
      ) : (
        <Card className="max-w-2xl p-5 sm:p-6">
          <ChargeForm
            action={createChargeAction}
            students={students.map((student) => ({
              value: student.id,
              label: `${student.name} · ${formatPhone(student.phone)}`,
            }))}
            services={services.map((service) => ({ value: service.id, label: service.name }))}
            classes={classes.map((item) => ({ value: item.id, label: item.name }))}
            lessons={lessons.map((lesson) => ({
              value: lesson.id,
              label: `${formatDateTime(lesson.startsAt, timeZone)} · ${lesson.title}`,
            }))}
            defaultStudentId={defaultStudentId}
            cancelHref={routes.finance}
          />
        </Card>
      )}
    </>
  );
}
