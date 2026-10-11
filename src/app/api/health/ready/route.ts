import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { readinessResponse } from "@/lib/server/readiness";

export const dynamic = "force-dynamic";

/**
 * Readiness: 200 {"status":"ready"} or 503 {"status":"not_ready"}. Reason codes are
 * included only with `Authorization: Bearer $CRON_SECRET`, and are always logged.
 */
export async function GET(request: NextRequest) {
  const { status, body } = await readinessResponse(request.headers.get("authorization"), getDb);
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
