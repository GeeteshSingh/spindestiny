import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/admin/handlers";

export const dynamic = "force-dynamic";

const ACTIONS = ["approve", "reject", "cancel", "retry"] as const;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; action: string }> }
) {
  const { id, action } = await params;
  if (!(ACTIONS as readonly string[]).includes(action))
    return NextResponse.json({ error: { code: "not_found" } }, { status: 404 });
  return adminRoute(`POST /api/admin/publications/[id]/${action}`, (api) =>
    api.publicationAction(request, id, action as (typeof ACTIONS)[number])
  );
}
