/**
 * Approved leaderboard order (ADR-016): score descending, then createdAt
 * (generation time) ascending, then id ascending. completedAt decides whether a
 * character is listed at all, never where.
 *
 * Ids compare by UTF-16 code unit (`<`), never `localeCompare`. Ids are ASCII-only
 * (12 lowercase base36 characters, enforced by a CHECK), and the "Character"."id"
 * column uses the "C" collation, so Postgres `ORDER BY id` compares bytes and gives
 * the same order whatever the database's default collation (ADR-021). Verified in
 * tests/integration/migration.test.ts on a database with a Danish ICU default.
 */
export type LeaderboardEntry = { score: number; createdAt: Date; id: string };

export function compareLeaderboard(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (a.score !== b.score) return b.score - a.score;
  const byTime = a.createdAt.getTime() - b.createdAt.getTime();
  if (byTime !== 0) return byTime;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function sortLeaderboard<T extends LeaderboardEntry>(entries: readonly T[]): T[] {
  return [...entries].sort(compareLeaderboard);
}
