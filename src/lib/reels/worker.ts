import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PrismaClient } from "@prisma/client";
import { logError } from "@/lib/server/log";
import type { ReelScript } from "./script";
import { REEL_TEMPLATE } from "@/config/reel-template";
import { inspectMp4File } from "./media";
import {
  claimNextRender,
  completeRender,
  failRender,
  PLATFORM_LIMITS,
  RENDER_LEASE_MS,
} from "./service";
import type { VideoStore } from "./storage";

/**
 * One worker step (Phase 12): claim a job, render it, store the file, record the result.
 * The renderer is injected: Remotion in `scripts/reel-worker.ts`, a fake in tests.
 */

export interface ReelRenderer {
  /** Writes an MP4 to `outputPath` and reports its duration. */
  render(script: ReelScript, outputPath: string): Promise<{ durationMs: number }>;
}

export type WorkerDeps = {
  db: PrismaClient;
  now: () => Date;
  store: VideoStore;
  renderer: ReelRenderer;
  leaseMs?: number;
};

export type StepResult =
  | { outcome: "idle" }
  | { outcome: "succeeded"; renderId: string; eligible: boolean }
  | { outcome: "retrying" | "failed" | "stale"; renderId: string };

export function storageKeyFor(script: ReelScript, renderId: string) {
  return `reels/${script.characterId}-t${script.templateVersion}-${renderId.slice(0, 8)}.mp4`;
}

export async function processNextRender(deps: WorkerDeps): Promise<StepResult> {
  const claim = await claimNextRender(deps, deps.leaseMs ?? RENDER_LEASE_MS);
  if (!claim) return { outcome: "idle" };
  const dir = await mkdtemp(join(tmpdir(), "spindestiny-reel-"));
  try {
    if (claim.script?.characterId !== claim.characterId) throw new Error("script_mismatch");
    const output = join(dir, "reel.mp4");
    await deps.renderer.render(claim.script, output);
    // Validate the file before storing it (Phase 15): a broken or non-compliant video is a
    // failed render, never a publishable one. Duration comes from the file itself.
    const media = await inspectMp4File(output, {
      width: REEL_TEMPLATE.width,
      height: REEL_TEMPLATE.height,
      ...PLATFORM_LIMITS,
    });
    if (!media.ok) throw new Error(`invalid_media: ${media.problems.join("; ")}`);
    const stored = await deps.store.put(storageKeyFor(claim.script, claim.id), output);
    const result = await completeRender(deps, claim, { ...stored, durationMs: media.durationMs! });
    if (result.outcome === "stale") {
      // Cancelled or taken over while rendering: don't keep a file nothing points to.
      await deps.store.delete(stored.storageKey).catch(() => {});
      return { outcome: "stale", renderId: claim.id };
    }
    return { outcome: "succeeded", renderId: claim.id, eligible: result.eligible };
  } catch (error) {
    logError("reel_render_error", { renderId: claim.id }, error);
    const failed = await failRender(deps, claim, error);
    return { outcome: failed.outcome, renderId: claim.id };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
