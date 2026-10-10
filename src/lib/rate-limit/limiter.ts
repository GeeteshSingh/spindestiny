import type { RateLimitStore } from "./store";

export type LimitWindow = { limit: number; windowMs: number };
export type LimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

function windowFor(bucket: string, window: LimitWindow, nowMs: number) {
  const index = Math.floor(nowMs / window.windowMs);
  return { key: `rl:${bucket}:${window.windowMs}:${index}`, endMs: (index + 1) * window.windowMs };
}

/** Denies when any window is already at its limit; Retry-After is the longest wait. */
export async function checkLimits(
  store: RateLimitStore,
  bucket: string,
  windows: readonly LimitWindow[],
  nowMs: number
): Promise<LimitDecision> {
  let retryAfterSeconds = 0;
  for (const window of windows) {
    const { key, endMs } = windowFor(bucket, window, nowMs);
    if ((await store.count(key)) >= window.limit) {
      retryAfterSeconds = Math.max(retryAfterSeconds, Math.ceil((endMs - nowMs) / 1000));
    }
  }
  return retryAfterSeconds > 0 ? { allowed: false, retryAfterSeconds } : { allowed: true };
}

export async function recordHit(
  store: RateLimitStore,
  bucket: string,
  windows: readonly LimitWindow[],
  member: string,
  nowMs: number
): Promise<void> {
  for (const window of windows) {
    const { key, endMs } = windowFor(bucket, window, nowMs);
    await store.add(key, member, endMs, nowMs);
  }
}
