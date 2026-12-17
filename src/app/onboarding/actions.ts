"use server";

import { redirect } from "next/navigation";

import { getCurrentSession } from "@/lib/auth/session";
import { ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { routes } from "@/lib/routes";
import { createOrganizationForOwner } from "@/modules/organizations/organization.service";

export type OnboardingState = {
  message?: string;
  fieldErrors?: { name?: string; timezone?: string };
  values?: { name: string; timezone: string };
};

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

export async function createOrganizationAction(
  _previous: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const session = await getCurrentSession();
  if (!session) redirect(routes.signIn);

  const input = { name: text(formData, "name"), timezone: text(formData, "timezone") };

  try {
    await createOrganizationForOwner(session.user.id, input);
  } catch (error) {
    const values = { name: input.name ?? "", timezone: input.timezone ?? "" };
    if (error instanceof ValidationError) {
      return {
        values,
        fieldErrors: {
          name: error.fieldErrors.name?.[0],
          timezone: error.fieldErrors.timezone?.[0],
        },
      };
    }
    logger.error("Onboarding failed", { userId: session.user.id, error });
    return { values, message: "Não foi possível criar sua organização. Tente novamente." };
  }

  redirect(routes.dashboard);
}
