import "server-only";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { requireOrganizationContext } from "@/lib/auth/session";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import { failure, formValues, type FormState } from "./form-state";

/**
 * Server action adapter: resolves the organization from the session (never
 * from the client), runs the use case and turns domain errors into form state.
 * On success it redirects (`redirectTo`) or refreshes the current page.
 */
export async function runAction<T>(
  name: string,
  formData: FormData | null,
  operation: (context: OrganizationContext, values: Record<string, string>) => Promise<T>,
  success: {
    message: string | ((result: T, context: OrganizationContext) => string);
    details?: (result: T, context: OrganizationContext) => string[];
    next?: (result: T) => string;
    redirectTo?: (result: T) => string;
  },
): Promise<FormState> {
  const { context } = await requireOrganizationContext();
  const values = formData ? formValues(formData) : {};
  let result: T;
  try {
    result = await operation(context, values);
  } catch (error) {
    return failure(error, { action: name, organizationId: context.organization.id }, values);
  }
  if (success.redirectTo) redirect(success.redirectTo(result));
  refresh();
  return {
    ok: true,
    message:
      typeof success.message === "function" ? success.message(result, context) : success.message,
    details: success.details?.(result, context),
    next: success.next?.(result),
  };
}
