import type { NextRequest } from "next/server";
import { route } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return route("GET /api/characters/[id]", (api) => api.character(request, id));
}
