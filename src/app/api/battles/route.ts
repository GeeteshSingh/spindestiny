import type { NextRequest } from "next/server";
import { createBattleHandlers } from "@/lib/battles/handlers";

export const dynamic = "force-dynamic";

const handlers = createBattleHandlers();

export async function POST(request: NextRequest) {
  return handlers.createBattle(request);
}
