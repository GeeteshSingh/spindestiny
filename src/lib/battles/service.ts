import type { PrismaClient } from "@prisma/client";
import type { GameRules } from "@/lib/generation/rules-schema";
import { findPublicCharacter } from "@/lib/characters/public-query";
import { toPublicCharacter, type PublicCharacter } from "@/lib/characters/public-view";
import { rulesForVersion } from "@/lib/generation/rules";
import { simulateBattle } from "./engine";
import { buildFighterPair } from "./snapshot";
import {
  saveBattle,
  findBattleByPublicId,
  type PersistedBattleSummary,
  type PublicBattleView,
} from "./repository";

export type BattleServiceDeps = {
  db: PrismaClient;
  rules: GameRules;
};

export type InitiateBattleInput = {
  heroCharacterId: string;
  villainCharacterId: string;
  idempotencyKey?: string | null;
};

export type ListEligibleParams = {
  alignment: "HERO" | "VILLAIN";
  limit?: number;
  cursor?: string;
};

export type EligibleFightersResult = {
  characters: PublicCharacter[];
  nextCursor: string | null;
};

/**
 * Initiates an authoritative, deterministic battle between a public Hero and Villain.
 * Verifies character eligibility, generates fighter snapshots, simulates deterministic combat,
 * and commits the result and event stream atomically.
 */
export async function initiateBattle(
  deps: BattleServiceDeps,
  input: InitiateBattleInput
): Promise<PersistedBattleSummary> {
  const [heroCharacter, villainCharacter] = await Promise.all([
    findPublicCharacter(deps.db, deps.rules, input.heroCharacterId),
    findPublicCharacter(deps.db, deps.rules, input.villainCharacterId),
  ]);

  const snapshots = buildFighterPair(heroCharacter, villainCharacter);
  const combatResult = simulateBattle(snapshots);

  return saveBattle(deps.db, combatResult, input.idempotencyKey);
}

/**
 * Retrieves a persisted battle by its public id. Never simulates combat or invokes LLMs.
 */
export async function getBattle(
  deps: { db: PrismaClient },
  publicId: string
): Promise<PublicBattleView | null> {
  return findBattleByPublicId(deps.db, publicId);
}

/**
 * Lists public completed characters eligible to participate in battles on the given side.
 */
export async function listEligibleFighters(
  deps: BattleServiceDeps,
  params: ListEligibleParams
): Promise<EligibleFightersResult> {
  const take = Math.min(Math.max(1, params.limit ?? 20), 50);

  const characters = await deps.db.character.findMany({
    where: {
      OR: [{ alignment: params.alignment }, { alignment: "ANTIHERO" }],
      completedAt: { not: null },
      hiddenAt: null,
    },
    orderBy: [{ score: "desc" }, { createdAt: "asc" }, { id: "asc" }],
    take: take + 1,
    ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
  });

  const hasMore = characters.length > take;
  const items = hasMore ? characters.slice(0, take) : characters;
  const nextCursor = hasMore ? items[items.length - 1].id : null;

  const publicCharacters = items.map((char) => {
    const rules =
      char.rulesVersion === deps.rules.version ? deps.rules : rulesForVersion(char.rulesVersion);
    return toPublicCharacter(rules, char);
  });

  return {
    characters: publicCharacters,
    nextCursor,
  };
}
