/**
 * Reel render worker (Phase 12, ADR-031). Runs outside the website, on any machine
 * with Node.js 22+, network access and a few GB of RAM. It claims queued jobs from the
 * database, renders them with Remotion (headless Chrome, downloaded on first run) and
 * uploads the MP4 to the configured video store. The website never waits for it: if no
 * worker runs, jobs simply stay queued.
 *
 *   npm run reel:worker            # keep polling
 *   npm run reel:worker -- --once  # one job, then exit (cron-style)
 *
 * It also advances Instagram publications (Phase 13) between renders, when publishing is
 * enabled and configured; otherwise those steps are no-ops.
 *
 * Env: DATABASE_URL; REEL_STORAGE=blob + BLOB_READ_WRITE_TOKEN (or REEL_LOCAL_DIR);
 * REEL_WORKER_POLL_MS (default 15000); INSTAGRAM_* (optional, Phase 13).
 */
import { resolve } from "node:path";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import { getDb } from "@/lib/db";
import { checkAssets } from "@/lib/reels/assets";
import type { ReelScript } from "@/lib/reels/script";
import { createVideoStore } from "@/lib/reels/storage";
import { processNextRender, type ReelRenderer } from "@/lib/reels/worker";
import { publishingFromEnv } from "@/lib/admin/handlers";
import { processNextPublication } from "@/lib/publishing/service";
import { COMPOSITION_ID } from "../remotion/root";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // File absent — fine.
  }
}

const once = process.argv.includes("--once");
const pollMs = Number(process.env.REEL_WORKER_POLL_MS ?? 15_000);
const root = resolve(import.meta.dirname, "..");

let serveUrl: Promise<string> | null = null;
const getServeUrl = () =>
  (serveUrl ??= bundle({
    entryPoint: resolve(root, "remotion/index.ts"),
    publicDir: resolve(root, "remotion/public"),
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        alias: { ...(config.resolve?.alias as object), "@": resolve(root, "src") },
      },
    }),
  }));

const remotion: ReelRenderer = {
  async render(script: ReelScript, outputPath: string) {
    const url = await getServeUrl();
    const inputProps = { script };
    const composition = await selectComposition({ serveUrl: url, id: COMPOSITION_ID, inputProps });
    await renderMedia({
      composition,
      serveUrl: url,
      codec: "h264",
      audioCodec: "aac",
      // Instagram: ≤ 25 Mbps VBR video, 128 kbps audio, 4:2:0, moov atom first.
      videoBitrate: "8M",
      audioBitrate: "128k",
      pixelFormat: "yuv420p",
      enforceAudioTrack: true,
      outputLocation: outputPath,
      inputProps,
      timeoutInMilliseconds: 120_000,
    });
    return { durationMs: Math.round((composition.durationInFrames / composition.fps) * 1000) };
  },
};

const db = getDb();
const store = createVideoStore();
let stopping = false;
process.on("SIGTERM", () => (stopping = true));
process.on("SIGINT", () => (stopping = true));

// Refuse to render with any unlisted, unapproved or modified asset (Phase 15).
const assets = await checkAssets(root);
if (!assets.ok) {
  for (const p of assets.problems)
    console.error(JSON.stringify({ event: "asset_check_failed", problem: p }));
  process.exit(1);
}

try {
  await ensureBrowser();
  const publishing = { db, now: () => new Date(), ...publishingFromEnv() };
  do {
    const result = await processNextRender({
      db,
      now: () => new Date(),
      store,
      renderer: remotion,
    });
    console.log(JSON.stringify({ event: "reel_worker_step", ...result }));
    let published = false;
    for (let i = 0; i < 5; i++) {
      const step = await processNextPublication(publishing);
      if (step.outcome === "idle") break;
      console.log(JSON.stringify({ event: "publish_step", ...step }));
      published = true;
      if (step.outcome === "paused") break;
    }
    if (once) break;
    if (result.outcome === "idle" && !published) await new Promise((r) => setTimeout(r, pollMs));
  } while (!stopping);
} finally {
  await db.$disconnect();
}
