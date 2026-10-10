import { z } from "zod";

/** Position of the last row on a page: (score, createdAt in epoch ms, id). ADR-021/022. */
export type LeaderboardPosition = { score: number; createdAtMs: number; id: string };

const cursorSchema = z.strictObject({
  s: z.number().int().min(6).max(680),
  t: z.number().int().nonnegative(),
  i: z.string().regex(/^[0-9a-z]{12}$/),
});

export function encodeCursor(position: LeaderboardPosition): string {
  return Buffer.from(
    JSON.stringify({ s: position.score, t: position.createdAtMs, i: position.id })
  ).toString("base64url");
}

/** Returns null for anything that isn't a well-formed cursor. */
export function decodeCursor(cursor: string): LeaderboardPosition | null {
  if (!/^[A-Za-z0-9_-]+$/.test(cursor)) return null;
  try {
    const parsed = cursorSchema.safeParse(
      JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))
    );
    return parsed.success
      ? { score: parsed.data.s, createdAtMs: parsed.data.t, id: parsed.data.i }
      : null;
  } catch {
    return null;
  }
}
