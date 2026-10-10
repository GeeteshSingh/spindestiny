import type { GameRules } from "./rules-schema";
import { rulesV1 } from "./rules-v1";
import { rulesV2 } from "./rules-v2";

/** Rules for new sessions. Existing characters keep the version they were generated with. */
export const CURRENT_RULES: GameRules = rulesV2;

const byVersion = new Map<number, GameRules>([
  [rulesV1.version, rulesV1],
  [rulesV2.version, rulesV2],
]);

/** The rules a stored character was generated with (its `rulesVersion`). */
export function rulesForVersion(version: number): GameRules {
  const rules = byVersion.get(version);
  if (!rules) throw new Error(`Unknown rules version ${version}`);
  return rules;
}
