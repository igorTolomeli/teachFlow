import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { resolveOrganizationContext } from "@/modules/organizations/organization.service";
import { routes } from "@/lib/routes";

import { auth } from "./auth";

/** Validates the session cookie against the database (once per request). */
export const getCurrentSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** For route handlers: validates the session from the incoming request headers. */
export function getSessionFromRequest(request: Request) {
  return auth.api.getSession({ headers: request.headers });
}

export async function requireSession() {
  const session = await getCurrentSession();
  if (!session) redirect(routes.signIn);
  return session;
}

/** Authenticated user with a verified organization membership; otherwise redirects. */
export const requireOrganizationContext = cache(async () => {
  const session = await requireSession();
  const context = await resolveOrganizationContext(session.user.id);
  if (!context) redirect(routes.onboarding);
  return { session, context };
});
