import type { Prisma, PrismaClient } from "@prisma/client";
import { fromDbAlignment } from "@/lib/characters/alignment";
import type { AlignmentId } from "@/lib/generation/rules-schema";
import type { LeaderboardPosition } from "./cursor";

export const CURRENT_SEASON = 1;
export type Board = "all" | "heroes" | "villains";

export type LeaderboardEntry = {
  rank: number;
  id: string;
  name: string;
  playerName: string | null;
  alignment: AlignmentId;
  rarity: string;
  score: number;
  createdAt: string;
};

/**
 * Keyset pagination in the approved order (ADR-016/021): score DESC, createdAt ASC,
 * id ASC. Only completed, visible characters of the current season. No COLLATE
 * override: `id` comparisons use the column's "C" collation, matching the indexes.
 */
function eligible(board: Board): Prisma.CharacterWhereInput {
  return {
    season: CURRENT_SEASON,
    completedAt: { not: null },
    hiddenAt: null,
    ...(board === "heroes"
      ? { alignment: "HERO" }
      : board === "villains"
        ? { alignment: "VILLAIN" }
        : {}),
  };
}

/** Rows strictly after `p` in leaderboard order. */
function after(p: LeaderboardPosition): Prisma.CharacterWhereInput {
  const createdAt = new Date(p.createdAtMs);
  return {
    OR: [
      { score: { lt: p.score } },
      { score: p.score, createdAt: { gt: createdAt } },
      { score: p.score, createdAt, id: { gt: p.id } },
    ],
  };
}

/** Rows at or before `p` in leaderboard order (for the rank of the next row). */
function atOrBefore(p: LeaderboardPosition): Prisma.CharacterWhereInput {
  const createdAt = new Date(p.createdAtMs);
  return {
    OR: [
      { score: { gt: p.score } },
      { score: p.score, createdAt: { lt: createdAt } },
      { score: p.score, createdAt, id: { lte: p.id } },
    ],
  };
}

/** Whether a character is listed on `board` (current season, completed, visible, right side). */
function onBoard(
  board: Board,
  c: { season: number; completedAt: Date | null; hiddenAt: Date | null; alignment: string }
): boolean {
  if (c.season !== CURRENT_SEASON || !c.completedAt || c.hiddenAt) return false;
  if (board === "heroes") return c.alignment === "HERO";
  if (board === "villains") return c.alignment === "VILLAIN";
  return true;
}

/**
 * A character's exact rank on `board` at query time, or null if it isn't listed there.
 * Same eligibility and order as listLeaderboard, so it equals the listed rank. Cost grows
 * with the rank (ADR-025).
 */
export async function leaderboardRank(
  db: PrismaClient,
  board: Board,
  character: {
    id: string;
    score: number;
    createdAt: Date;
    season: number;
    completedAt: Date | null;
    hiddenAt: Date | null;
    alignment: string;
  }
): Promise<number | null> {
  if (!onBoard(board, character)) return null;
  const position = {
    score: character.score,
    createdAtMs: character.createdAt.getTime(),
    id: character.id,
  };
  return db.character.count({ where: { AND: [eligible(board), atOrBefore(position)] } });
}

export async function listLeaderboard(
  db: PrismaClient,
  input: { board: Board; cursor: LeaderboardPosition | null; limit: number }
) {
  const base = eligible(input.board);
  const where = input.cursor ? { AND: [base, after(input.cursor)] } : base;
  const rows = await db.character.findMany({
    where,
    orderBy: [{ score: "desc" }, { createdAt: "asc" }, { id: "asc" }],
    take: input.limit + 1,
    select: {
      id: true,
      name: true,
      playerName: true,
      alignment: true,
      rarity: true,
      score: true,
      createdAt: true,
    },
  });
  const page = rows.slice(0, input.limit);
  const firstRank = input.cursor
    ? (await db.character.count({ where: { AND: [base, atOrBefore(input.cursor)] } })) + 1
    : 1;
  const last = page.at(-1);
  return {
    entries: page.map((row, i): LeaderboardEntry => ({
      rank: firstRank + i,
      id: row.id,
      name: row.name,
      playerName: row.playerName,
      alignment: fromDbAlignment(row.alignment),
      rarity: row.rarity.toLowerCase(),
      score: row.score,
      createdAt: row.createdAt.toISOString(),
    })),
    next:
      rows.length > input.limit && last
        ? { score: last.score, createdAtMs: last.createdAt.getTime(), id: last.id }
        : null,
  };
}
