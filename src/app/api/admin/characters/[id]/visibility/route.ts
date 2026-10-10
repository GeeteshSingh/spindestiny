import type { NextRequest } from "next/server";
import { adminRoute } from "@/lib/admin/handlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return adminRoute("POST /api/admin/characters/[id]/visibility", (api) =>
    api.setVisibility(request, id)
  );
}
