import type { NextRequest } from "next/server";
import { adminRoute } from "@/lib/admin/handlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return adminRoute("POST /api/admin/publishing/settings", (api) =>
    api.publishingSettings(request)
  );
}
