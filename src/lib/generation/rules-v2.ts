import { parseGameRules } from "./rules-schema";
import { rulesV1 } from "./rules-v1";

/**
 * Game rules version 2, approved 2026-10-10 (ADR-026, Option A: season 1).
 * Source of truth: docs/GAME_RULES.md, "Rules version 2".
 *
 * Identical to version 1 except the alignment wheel: Hero 40%, Villain 40%, Antihero 20%.
 * Stat bands, trait pools, tiers, bonuses, the score formula and rarity thresholds are
 * copied from v1 so they cannot drift. Alignment never affects the score.
 */
export const rulesV2 = parseGameRules({
  ...structuredClone(rulesV1),
  version: 2,
  alignments: [
    { id: "hero", label: "Hero", weight: 4000 },
    { id: "villain", label: "Villain", weight: 4000 },
    { id: "antihero", label: "Antihero", weight: 2000 },
  ],
});
