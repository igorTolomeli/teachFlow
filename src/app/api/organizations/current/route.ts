import { NextResponse } from "next/server";

import { getSessionFromRequest } from "@/lib/auth/session";
import { UnauthenticatedError } from "@/lib/errors";
import { errorResponse } from "@/lib/http";
import { requireOrganizationAccess } from "@/modules/organizations/organization.service";

/** The organization resolved on the server for the authenticated user. */
export async function GET(request: Request) {
  try {
    const session = await getSessionFromRequest(request);
    if (!session) throw new UnauthenticatedError();

    const context = await requireOrganizationAccess(session.user.id);

    return NextResponse.json({
      organization: context.organization,
      membership: { id: context.membershipId, role: context.role },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
