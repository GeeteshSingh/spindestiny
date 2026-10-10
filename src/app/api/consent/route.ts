import type { NextRequest } from "next/server";
import { formsRoute } from "@/lib/forms/handlers";

export const dynamic = "force-dynamic";

export function POST(request: NextRequest) {
  return formsRoute((api) => api.consent(request));
}
