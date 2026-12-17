import { NextResponse } from "next/server";

import { getSessionFromRequest } from "@/lib/auth/session";
import { UnauthenticatedError } from "@/lib/errors";
import { errorResponse } from "@/lib/http";
import { requireOrganizationAccess } from "@/modules/organizations/organization.service";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ organizationId: string }> },
) {
  try {
    const session = await getSessionFromRequest(request);
    if (!session) throw new UnauthenticatedError();

    const { organizationId } = await params;
    const context = await requireOrganizationAccess(session.user.id, organizationId);

    return NextResponse.json({
      organization: context.organization,
      membership: { id: context.membershipId, role: context.role },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
