/**
 * Storage for fixed-window rate limits that count *distinct members* per window, so
 * repeating the same request (same idempotency key) does not use extra budget.
 */
export interface RateLimitStore {
  count(key: string): Promise<number>;
  /** Adds `member` to the window's set; the set may be discarded after `expireAtMs`. */
  add(key: string, member: string, expireAtMs: number, nowMs?: number): Promise<void>;
}
