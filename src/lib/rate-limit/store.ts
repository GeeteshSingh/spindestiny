/** One fixed window to check and record in a single admission. */
export type WindowSlot = { key: string; limit: number; expireAtMs: number };

/**
 * Storage for fixed-window rate limits that count *distinct members* per window, so
 * repeating the same request (same idempotency key) does not use extra budget.
 */
export interface RateLimitStore {
  /**
   * Atomically: for every slot, the member is admissible if it is already counted in
   * that window or the window has fewer than `limit` members. If every slot admits it,
   * the member is added to every window (which expires at `expireAtMs`); otherwise
   * nothing is recorded. Returns the indexes of the slots that refused.
   */
  admit(member: string, slots: readonly WindowSlot[], nowMs: number): Promise<{ denied: number[] }>;
}
