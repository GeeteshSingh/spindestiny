import type { RateLimitStore, WindowSlot } from "./store";

const PRUNE_INTERVAL_MS = 10_000;

/**
 * In-process store. Used in development and as the fallback when Upstash is not
 * configured. Admission is atomic within one server process (no await between check
 * and record). Limits are per instance, so on multi-instance hosting they are weaker
 * than the Upstash store (ADR-005/ADR-018/ADR-023).
 */
export class MemoryRateLimitStore implements RateLimitStore {
  private windows = new Map<string, { expireAtMs: number; members: Set<string> }>();
  private lastPruneMs = -Infinity;

  async admit(member: string, slots: readonly WindowSlot[], nowMs: number) {
    this.prune(nowMs);
    const denied: number[] = [];
    slots.forEach((slot, i) => {
      const members = this.windows.get(slot.key)?.members;
      if (!members?.has(member) && (members?.size ?? 0) >= slot.limit) denied.push(i);
    });
    if (denied.length === 0) {
      for (const slot of slots) {
        let entry = this.windows.get(slot.key);
        if (!entry) {
          entry = { expireAtMs: slot.expireAtMs, members: new Set() };
          this.windows.set(slot.key, entry);
        }
        entry.members.add(member);
      }
    }
    return { denied };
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
