import type { RateLimitStore } from "./store";

const PRUNE_INTERVAL_MS = 10_000;

/**
 * In-process store. Used in development and as the fallback when Upstash is not
 * configured. Limits are per server instance, so on multi-instance hosting they are
 * weaker than the Upstash store (documented in ADR-005/ADR-018).
 */
export class MemoryRateLimitStore implements RateLimitStore {
  private windows = new Map<string, { expireAtMs: number; members: Set<string> }>();
  private lastPruneMs = -Infinity;

  async count(key: string): Promise<number> {
    return this.windows.get(key)?.members.size ?? 0;
  }

  async add(key: string, member: string, expireAtMs: number, nowMs = Date.now()): Promise<void> {
    this.prune(nowMs);
    let entry = this.windows.get(key);
    if (!entry) {
      entry = { expireAtMs, members: new Set() };
      this.windows.set(key, entry);
    }
    entry.members.add(member);
  }

  size(): number {
    return this.windows.size;
  }

  private prune(nowMs: number) {
    if (nowMs - this.lastPruneMs < PRUNE_INTERVAL_MS) return;
    this.lastPruneMs = nowMs;
    for (const [key, entry] of this.windows) {
      if (entry.expireAtMs <= nowMs) this.windows.delete(key);
    }
  }
}
