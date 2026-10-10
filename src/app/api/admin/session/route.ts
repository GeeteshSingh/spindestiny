import type { NextRequest } from "next/server";
import { adminRoute } from "@/lib/admin/handlers";

export const dynamic = "force-dynamic";

export function POST(request: NextRequest) {
  return adminRoute("POST /api/admin/session", (api) => api.login(request));
}

export function DELETE(request: NextRequest) {
  return adminRoute("DELETE /api/admin/session", (api) => api.logout(request));
}
