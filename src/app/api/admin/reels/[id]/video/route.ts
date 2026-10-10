import type { NextRequest } from "next/server";
import { adminRoute } from "@/lib/admin/handlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return adminRoute("GET /api/admin/reels/[id]/video", (api) => api.reelVideo(request, id));
}
