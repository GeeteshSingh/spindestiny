import { fetchRealmPowerMeasure, type RealmPowerMeasure } from "@/lib/leaderboard/power-measure";
import { headers } from "next/headers";
import { cache } from "react";
import { findPublicCharacter } from "@/lib/characters/public-query";
import { findBattleByPublicId, type PublicBattleView } from "@/lib/battles/repository";
import type { PublicCharacter } from "@/lib/characters/public-view";
import { getDb } from "@/lib/db";
import { CURRENT_RULES } from "@/lib/generation/rules";
import type { LeaderboardPosition } from "@/lib/leaderboard/cursor";
import { leaderboardRank, listLeaderboard, type Board } from "@/lib/leaderboard/query";
import { logFailure } from "@/lib/server/log";

/**
 * Server-only data access for the public pages (character page, leaderboards, home).
 * Pages call the same functions as the API (no HTTP round trip to ourselves).
 * `cache` deduplicates lookups within one request (layout, metadata, page, image).
 */

export const getPublicCharacter = cache((id: string): Promise<PublicCharacter | null> =>
  findPublicCharacter(getDb(), CURRENT_RULES, id)
);

export const getPublicBattle = cache((publicId: string): Promise<PublicBattleView | null> =>
  findBattleByPublicId(getDb(), publicId)
);

/** Exact ranks on the combined board and on the character's side, if listed. */
export const getCharacterRanks = cache(async (id: string) => {
  const db = getDb();
  const row = await db.character.findUnique({
    where: { id },
    select: {
      id: true,
      score: true,
      createdAt: true,
      season: true,
      completedAt: true,
      hiddenAt: true,
      alignment: true,
    },
  });
  if (!row) return { all: null, side: null };
  // Antiheroes are on the all-characters board only (ADR-026).
  const side: Board | null =
    row.alignment === "HERO" ? "heroes" : row.alignment === "VILLAIN" ? "villains" : null;
  const [all, sideRank] = await Promise.all([
    leaderboardRank(db, "all", row),
    side ? leaderboardRank(db, side, row) : null,
  ]);
  return { all, side: sideRank };
});

export const LEADERBOARD_PAGE_SIZE = 25;

export function getLeaderboardPage(
  board: Board,
  cursor: LeaderboardPosition | null,
  limit = LEADERBOARD_PAGE_SIZE
) {
  return listLeaderboard(getDb(), { board, cursor, limit });
}

export function getLeaderboardPowerMeasure(): Promise<RealmPowerMeasure> {
  return fetchRealmPowerMeasure(getDb());
}

/**
 * Origin for absolute public URLs (share link, canonical, Open Graph). The configured
 * NEXT_PUBLIC_SITE_URL wins (required in production, see LAUNCH_CHECKLIST.md); otherwise
 * the request's own origin, so local and test servers on any port link to themselves.
 */
export async function publicOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return new URL(configured).origin;
  const h = await headers();
  const forwarded = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  // Never echo a malformed Host header into links.
  const host = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(forwarded) ? forwarded : "localhost:3000";
  const proto = h.get("x-forwarded-proto") === "https" ? "https" : "http";
  return `${proto}://${host}`;
}

/** Logs a failure without request data, tokens or stack traces (same policy as the API). */
export function logPageError(page: string, error: unknown) {
  logFailure("page_error", { page }, error);
}
