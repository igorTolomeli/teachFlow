import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { classPath } from "@/lib/routes";
import { getClass } from "@/modules/classes/class.service";

import { orNotFound } from "../../../_lib/not-found";
import { updateClassAction } from "../../actions";
import { ClassForm } from "../../class-form";
import { loadScheduleOptions } from "../../../_lib/schedule-options";

export const metadata: Metadata = { title: "Editar turma" };

export default async function EditClassPage(props: PageProps<"/turmas/[id]/editar">) {
  const { context } = await requireOrganizationContext();
  const { id } = await props.params;
  const item = await orNotFound(getClass(context, id));
  if (item.status === "ENDED") redirect(classPath(item.id));
  const options = await loadScheduleOptions(context);

  // Keeps the current (possibly deactivated) choices selectable so the form opens intact.
  if (!options.services.some((service) => service.id === item.serviceId)) {
    options.services.unshift({
      id: item.serviceId,
      name: `${item.serviceName} (inativo)`,
      modalityName: item.modalityName,
      format: item.serviceFormat,
      durationMinutes: item.durationMinutes,
      capacity: item.capacity,
    });
  }
  if (!options.locations.some((location) => location.id === item.locationId)) {
    options.locations.unshift({ id: item.locationId, name: `${item.locationName} (inativo)` });
  }

  return (
    <>
      <PageHeader
        eyebrow="Editar turma"
        title={item.name}
        description="Alterar dias, horários, local ou professor recria apenas as aulas futuras ainda não modificadas."
      />
      <Card className="max-w-3xl p-5 sm:p-6">
        <ClassForm
          action={updateClassAction.bind(null, item.id)}
          {...options}
          initial={{
            name: item.name,
            description: item.description,
            serviceId: item.serviceId,
            locationId: item.locationId,
            teacherMembershipId: item.teacherMembershipId,
            capacity: item.capacity,
            durationMinutes: item.durationMinutes,
            startDate: item.startDate,
            endDate: item.endDate,
            schedules: item.schedules,
          }}
          cancelHref={classPath(item.id)}
          defaultTeacherId={item.teacherMembershipId}
          defaultStartDate={item.startDate}
        />
      </Card>
    </>
  );
}
