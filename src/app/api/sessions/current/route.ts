import type { NextRequest } from "next/server";
import { route } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return route("GET /api/sessions/current", (api) => api.getCurrentSession(request));
}
