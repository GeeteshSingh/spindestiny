import type { NextRequest } from "next/server";
import { runCleanup } from "@/lib/cron/handler";
import { getDb } from "@/lib/db";
import { createVideoStore } from "@/lib/reels/storage";
import { logError } from "@/lib/server/log";

function videoStore() {
  try {
    return createVideoStore();
  } catch (error) {
    logError("reel_store_config_error", {}, error);
    return null;
  }
}

export const dynamic = "force-dynamic";

/** Daily retention cleanup (vercel.json cron). Requires Authorization: Bearer $CRON_SECRET. */
export function GET(request: NextRequest) {
  return runCleanup(request, {
    db: getDb(),
    secret: process.env.CRON_SECRET,
    now: () => new Date(),
    store: videoStore(),
  });
}
