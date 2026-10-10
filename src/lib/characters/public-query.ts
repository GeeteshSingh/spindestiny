import type { PrismaClient } from "@prisma/client";
import { rulesForVersion } from "@/lib/generation/rules";
import type { GameRules } from "@/lib/generation/rules-schema";
import { PUBLIC_ID_PATTERN } from "@/lib/sessions/crypto";
import { toPublicCharacter, type PublicCharacter } from "./public-view";

/**
 * The single lookup behind GET /api/characters/{id} and the /characters/[id] page.
 * Only completed, visible characters are public; anything else (unknown, malformed,
 * unfinished, hidden) is indistinguishable null, so unfinished ids can't be probed.
 */
export async function findPublicCharacter(
  db: PrismaClient,
  rules: GameRules,
  id: string
): Promise<PublicCharacter | null> {
  if (!PUBLIC_ID_PATTERN.test(id)) return null;
  const character = await db.character.findFirst({
    where: { id, completedAt: { not: null }, hiddenAt: null },
  });
  if (!character) return null;
  // Each character is described with the rules it was generated with.
  const own =
    character.rulesVersion === rules.version ? rules : rulesForVersion(character.rulesVersion);
  return toPublicCharacter(own, character);
}
