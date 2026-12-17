import { NextResponse } from "next/server";

import { isDatabaseReachable } from "@/lib/database/health";

export const dynamic = "force-dynamic";

/** Liveness + database connectivity, used by the Docker healthcheck. Exposes no details. */
export async function GET() {
  const healthy = await isDatabaseReachable();
  return NextResponse.json(
    { status: healthy ? "ok" : "unavailable" },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
