import type { OrganizationRole } from "@/generated/prisma/enums";

import { BRAZIL_TIME_ZONES } from "./timezones";

export const ROLE_LABELS: Record<OrganizationRole, string> = {
  OWNER: "Proprietário",
};

export function timeZoneLabel(timeZone: string) {
  return BRAZIL_TIME_ZONES.find((zone) => zone.value === timeZone)?.label ?? timeZone;
}
