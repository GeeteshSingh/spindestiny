import type { NextRequest } from "next/server";
import { publishingFromEnv } from "@/lib/admin/handlers";
import { runCronJob } from "@/lib/cron/handler";
import { getDb } from "@/lib/db";
import { processNextPublication, type PublishStep } from "@/lib/publishing/service";

export const dynamic = "force-dynamic";

/**
 * Publisher steps (Phase 13). The render worker already runs these; this route is for
 * deployments that schedule it instead (every few minutes needs a Vercel Pro plan). Does
 * nothing unless publishing is enabled, configured, not paused and not in MANUAL mode.
 */
export function GET(request: NextRequest) {
  return runCronJob(request, process.env.CRON_SECRET, "publish_step", async () => {
    const deps = { db: getDb(), now: () => new Date(), ...publishingFromEnv() };
    const steps: PublishStep[] = [];
    for (let i = 0; i < 5; i++) {
      const step = await processNextPublication(deps);
      steps.push(step);
      if (step.outcome === "idle" || step.outcome === "paused") break;
    }
    return { steps };
  });
}
