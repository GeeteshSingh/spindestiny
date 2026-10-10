import type { NextRequest } from "next/server";
import { route } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";

export function POST(request: NextRequest) {
  return route("POST /api/sessions/current/antihero-path", (api) => api.antiheroPath(request));
}
