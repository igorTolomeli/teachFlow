import { NextResponse } from "next/server";

import { requireOrganizationContext } from "@/lib/auth/session";
import { buildOfficialTemplate } from "@/modules/import/import.template";

export async function GET() {
  await requireOrganizationContext();
  const file = await buildOfficialTemplate();
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="teachflow-modelo.xlsx"',
      "cache-control": "private, no-store",
    },
  });
}
