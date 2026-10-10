import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/admin/handlers";

export const dynamic = "force-dynamic";

const ACTIONS = ["check-credentials", "pause", "resume"] as const;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ action: string }> }
) {
  const { action } = await params;
  if (!(ACTIONS as readonly string[]).includes(action))
    return NextResponse.json({ error: { code: "not_found" } }, { status: 404 });
  return adminRoute(`POST /api/admin/publishing/${action}`, (api) =>
    api.publishingAction(request, action as (typeof ACTIONS)[number])
  );
}
