import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { REEL_REACTION_THRESHOLDS, type ReelReactionThresholds } from "@/config/reel-reactions";

/**
 * Reaction thresholds (Phase 14, ADR-033): defaults in `src/config/reel-reactions.ts`,
 * optionally overridden by an admin (`PublishingSettings.reactionThresholds`). Overrides
 * apply to reels requested afterwards; existing render scripts are frozen and unchanged.
 */

const int = (min: number, max: number) => z.number().int().min(min).max(max);

export const thresholdsSchema = z
  .strictObject({
    weakTotal: int(6, 600),
    strongTotal: int(6, 600),
    lowStat: int(1, 100),
    highStat: int(1, 100),
    balancedSpread: int(0, 99),
    cooldownReels: int(0, 100),
  })
  .refine((t) => t.weakTotal < t.strongTotal, {
    message: "The weak total must be below the strong total.",
  })
  .refine((t) => t.lowStat < t.highStat, { message: "The low stat must be below the high stat." });

export type ThresholdOverrides = z.infer<typeof thresholdsSchema>;

/** Valid overrides, or the defaults (a corrupt stored value never breaks rendering). */
export function effectiveThresholds(stored: unknown): ReelReactionThresholds {
  const parsed = thresholdsSchema.safeParse(stored);
  return parsed.success ? (parsed.data as ReelReactionThresholds) : REEL_REACTION_THRESHOLDS;
}

export async function loadThresholds(db: PrismaClient): Promise<ReelReactionThresholds> {
  const settings = await db.publishingSettings.findUnique({
    where: { id: 1 },
    select: { reactionThresholds: true },
  });
  return effectiveThresholds(settings?.reactionThresholds);
}
