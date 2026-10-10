/**
 * Production asset checklist for reels (Phase 15): `npm run assets:check`.
 * Exits non-zero if any reel asset is unlisted, unapproved or changed since approval.
 */
import { resolve } from "node:path";
import { checkAssets } from "@/lib/reels/assets";

const result = await checkAssets(resolve(import.meta.dirname, ".."));
for (const p of result.problems) console.error(`✗ ${p}`);
console.log(
  result.ok ? `Asset checklist passed (${result.checked} assets).` : "Asset checklist FAILED."
);
process.exit(result.ok ? 0 : 1);
