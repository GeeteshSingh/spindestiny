import type { RateLimitStore, WindowSlot } from "./store";

export type LimitWindow = { limit: number; windowMs: number };
export type LimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/** `{bucket}` is a Redis hash tag, keeping all of a bucket's windows in one slot. */
export function windowSlot(bucket: string, window: LimitWindow, nowMs: number): WindowSlot {
  const index = Math.floor(nowMs / window.windowMs);
  return {
    key: `rl:{${bucket}}:${window.windowMs}:${index}`,
    limit: window.limit,
    expireAtMs: (index + 1) * window.windowMs,
  };
}

/**
 * Checks and records in one atomic store operation, so concurrent requests cannot all
 * pass a check before any of them is recorded. Denied attempts are not recorded.
 * Retry-After is the longest wait among the windows that refused.
 */
export async function admit(
  store: RateLimitStore,
  bucket: string,
  windows: readonly LimitWindow[],
  member: string,
  nowMs: number
): Promise<LimitDecision> {
  const slots = windows.map((w) => windowSlot(bucket, w, nowMs));
  const { denied } = await store.admit(member, slots, nowMs);
  if (denied.length === 0) return { allowed: true };
  const retryAfterSeconds = Math.max(
    ...denied.map((i) => Math.ceil((slots[i]!.expireAtMs - nowMs) / 1000))
  );
  return { allowed: false, retryAfterSeconds: Math.max(1, retryAfterSeconds) };
}
