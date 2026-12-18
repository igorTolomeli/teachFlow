import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { toLocalDate } from "@/lib/local-time";
import { routes } from "@/lib/routes";

import { createClassAction } from "../actions";
import { ClassForm } from "../class-form";
import { loadScheduleOptions } from "../../_lib/schedule-options";
import { SetupRequired } from "../../_components/setup-required";

export const metadata: Metadata = { title: "Nova turma" };

export default async function NewClassPage() {
  const { context } = await requireOrganizationContext();
  const options = await loadScheduleOptions(context);
  const ready = options.services.length > 0 && options.locations.length > 0;

  return (
    <>
      <PageHeader
        eyebrow="Turmas"
        title="Nova turma"
        description="As aulas dos próximos dias são criadas automaticamente na agenda."
      />
      {ready ? (
        <Card className="max-w-3xl p-5 sm:p-6">
          <ClassForm
            action={createClassAction}
            {...options}
            cancelHref={routes.classes}
            defaultTeacherId={context.membershipId}
            defaultStartDate={toLocalDate(new Date(), context.organization.timezone)}
          />
        </Card>
      ) : (
        <SetupRequired services={options.services.length} locations={options.locations.length} />
      )}
    </>
  );
}
