/**
 * Reel selection and publishing policy (Phase 13, ADR-032). Settings an admin changes at
 * runtime (mode, daily limit, threshold) live in the database (`PublishingSettings`);
 * these are the fixed weights and timings.
 */

/** Selection score weights (0–100 after capping). Higher = more entertaining. */
export const SELECTION_WEIGHTS = {
  rarity: { common: 0, uncommon: 7, rare: 14, epic: 22, legendary: 30 },
  /** Per matched "unusual combination" reaction (contradictory, pet carries, bad weapon). */
  unusualCombination: 12,
  unusualCombinationMax: 24,
  companion: { rare: 5, legendary: 10 },
  power: { rare: 4, legendary: 8 },
  /** The verdict came from a specific rule rather than the generic fallback. */
  specificVerdict: 8,
  antihero: 5,
  /** Any stat at 1–5 or 97–100. */
  extremeStat: 5,
  /** Video length in the sweet spot for Reels (15–60 s). */
  goodLength: 5,
  /** Penalty when a reel with the same rarity, alignment and lead reaction was queued in the last week. */
  similarRecent: -15,
} as const;

export const SIMILARITY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** The review queue holds at most this many times the daily limit. */
export const REVIEW_QUEUE_FACTOR = 3;
/** Characters considered for automatic rendering: completed within this window. */
export const AUTO_RENDER_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

/** Instagram processing: poll once a minute for at most 10 minutes (Meta suggests ≤ 5). */
export const POLL_INTERVAL_MS = 60_000;
export const PROCESSING_TIMEOUT_MS = 10 * 60_000;
/** Container creations per publication before it fails for good. */
export const MAX_UPLOAD_ATTEMPTS = 3;
/** A worker owns a publication step for this long. */
export const PUBLISH_LEASE_MS = 2 * 60_000;
export const RATE_LIMIT_DELAY_MS = 60 * 60_000;
export const DAILY_LIMIT_DELAY_MS = 6 * 60 * 60_000;

/** Typed exactly to switch on automatic publishing (ADR-032). */
export const AUTO_PUBLISH_CONFIRMATION = "enable automatic publishing";

export const CAPTION = {
  hashtags: "#SpinDestiny",
  maxLength: 2200,
} as const;
