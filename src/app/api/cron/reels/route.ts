import type { NextRequest } from "next/server";
import { publishingFromEnv, siteHost } from "@/lib/admin/handlers";
import { runCronJob } from "@/lib/cron/handler";
import { getDb } from "@/lib/db";
import { runSelection } from "@/lib/publishing/service";

export const dynamic = "force-dynamic";

/**
 * Daily reel selection (Phase 13, vercel.json): requests renders for the best new
 * characters (if enabled) and queues the best rendered reels for review. Never calls
 * Instagram. Requires Authorization: Bearer $CRON_SECRET.
 */
export function GET(request: NextRequest) {
  return runCronJob(request, process.env.CRON_SECRET, "reel_selection", async () => ({
    ...(await runSelection({
      db: getDb(),
      now: () => new Date(),
      site: siteHost(),
      ...publishingFromEnv(),
    })),
  }));
}
