/**
 * Approved leaderboard order (ADR-016): score descending, then createdAt
 * (generation time) ascending, then id ascending. completedAt decides whether a
 * character is listed at all, never where.
 *
 * Ids are 12 lowercase base36 characters, so plain string comparison here matches
 * Postgres `ORDER BY id` (verified against the database in the migration test).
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
