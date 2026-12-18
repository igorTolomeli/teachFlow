import "server-only";

import { listLocations, listServices } from "@/modules/catalog/catalog.service";
import {
  listTeachers,
  type OrganizationContext,
} from "@/modules/organizations/organization.service";

/** Active services (of active modalities), locations and teachers for class and lesson forms. */
export async function loadScheduleOptions(context: OrganizationContext) {
  const [services, locations, teachers] = await Promise.all([
    listServices(context, { status: "ACTIVE" }),
    listLocations(context, { status: "ACTIVE" }),
    listTeachers(context),
  ]);
  return {
    services: services
      .filter((service) => service.modality.status === "ACTIVE")
      .map((service) => ({
        id: service.id,
        name: service.name,
        modalityName: service.modality.name,
        format: service.format,
        durationMinutes: service.durationMinutes,
        capacity: service.capacity,
      })),
    locations: locations.map((location) => ({ id: location.id, name: location.name })),
    teachers: teachers.map((teacher) => ({
      membershipId: teacher.membershipId,
      name: teacher.name,
    })),
  };
}
