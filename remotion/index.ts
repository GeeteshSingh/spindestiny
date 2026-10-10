import { registerRoot } from "remotion";
import { RemotionRoot } from "./root";

// Remotion entry point (Phase 12, ADR-031). Bundled by the render worker only
// (`scripts/reel-worker.ts`); never imported by the Next.js app.
registerRoot(RemotionRoot);
