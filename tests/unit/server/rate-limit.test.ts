// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { checkLimits, recordHit, type LimitWindow } from "@/lib/rate-limit/limiter";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { UpstashRateLimitStore } from "@/lib/rate-limit/upstash-store";

const MINUTE = 60_000;
const HOUR = 3_600_000;
const windows: LimitWindow[] = [
  { limit: 3, windowMs: MINUTE },
  { limit: 10, windowMs: HOUR },
];
const t0 = Date.UTC(2026, 9, 11, 10, 0, 0);

describe("rate limiter with the in-memory store", () => {
  it("allows up to the limit and then returns Retry-After until the window ends", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 3; i++) {
      expect(await checkLimits(store, "ip:a", windows, t0 + i)).toEqual({ allowed: true });
      await recordHit(store, "ip:a", windows, `m${i}`, t0 + i);
    }
    const denied = await checkLimits(store, "ip:a", windows, t0 + 10_000);
    expect(denied).toEqual({ allowed: false, retryAfterSeconds: 50 });
  });

  it("resets when the window ends", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 3; i++) await recordHit(store, "ip:a", windows, `m${i}`, t0);
    expect((await checkLimits(store, "ip:a", windows, t0 + MINUTE - 1)).allowed).toBe(false);
    expect((await checkLimits(store, "ip:a", windows, t0 + MINUTE)).allowed).toBe(true);
  });

  it("enforces the hourly limit across minute windows", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 10; i++) await recordHit(store, "ip:a", windows, `m${i}`, t0 + i * MINUTE);
    const denied = await checkLimits(store, "ip:a", windows, t0 + 10 * MINUTE);
    expect(denied).toEqual({ allowed: false, retryAfterSeconds: 50 * 60 });
  });

  it("counts distinct members, so a repeated member is free", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 5; i++) await recordHit(store, "ip:a", windows, "same-key", t0);
    expect(await checkLimits(store, "ip:a", windows, t0)).toEqual({ allowed: true });
  });

  it("keeps buckets independent", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 3; i++) await recordHit(store, "ip:a", windows, `m${i}`, t0);
    expect(await checkLimits(store, "ip:b", windows, t0)).toEqual({ allowed: true });
  });

  it("drops expired windows so memory does not grow without bound", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 100; i++) await recordHit(store, `ip:${i}`, windows, "m", t0);
    await recordHit(store, "ip:new", windows, "m", t0 + 2 * HOUR);
    expect(store.size()).toBe(2); // only ip:new's two current windows remain
  });
});

describe("Upstash REST store", () => {
  it("counts with SCARD and records with SADD + PEXPIREAT", async () => {
    const calls: unknown[] = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({
        url,
        body: JSON.parse(String(init.body)),
        auth: (init.headers as Record<string, string>).Authorization,
      });
      return new Response(JSON.stringify([{ result: 2 }, { result: 1 }]), { status: 200 });
    });
    const store = new UpstashRateLimitStore(
      "https://db.upstash.io",
      "tok",
      fetchMock as typeof fetch
    );
    await store.add("rl:ip:a:60000:0", "m1", 120_000);
    expect(await store.count("rl:ip:a:60000:0")).toBe(2);
    expect(calls).toEqual([
      {
        url: "https://db.upstash.io/pipeline",
        body: [
          ["SADD", "rl:ip:a:60000:0", "m1"],
          ["PEXPIREAT", "rl:ip:a:60000:0", "120000"],
        ],
        auth: "Bearer tok",
      },
      {
        url: "https://db.upstash.io/pipeline",
        body: [["SCARD", "rl:ip:a:60000:0"]],
        auth: "Bearer tok",
      },
    ]);
  });

  it("throws on HTTP errors so callers can decide how to fail", async () => {
    const fetchMock = vi.fn(async () => new Response("nope", { status: 500 }));
    const store = new UpstashRateLimitStore(
      "https://db.upstash.io",
      "tok",
      fetchMock as typeof fetch
    );
    await expect(store.count("k")).rejects.toThrow(/Upstash/);
  });
});
