import type { NextRequest } from "next/server";
import { createBattleHandlers } from "@/lib/battles/handlers";

export const dynamic = "force-dynamic";

const handlers = createBattleHandlers();

export async function GET(request: NextRequest) {
  return handlers.listEligible(request);
}
