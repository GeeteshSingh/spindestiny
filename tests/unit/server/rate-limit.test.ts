// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { admit, type LimitWindow } from "@/lib/rate-limit/limiter";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { ADMIT_SCRIPT, UpstashRateLimitStore } from "@/lib/rate-limit/upstash-store";

const MINUTE = 60_000;
const HOUR = 3_600_000;
const windows: LimitWindow[] = [
  { limit: 3, windowMs: MINUTE },
  { limit: 10, windowMs: HOUR },
];
const t0 = Date.UTC(2026, 9, 11, 10, 0, 0);

describe("rate limiter with the in-memory store", () => {
  it("admits up to the limit, then returns Retry-After until the window ends", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 3; i++) {
      expect(await admit(store, "ip:a", windows, `m${i}`, t0 + i)).toEqual({ allowed: true });
    }
    expect(await admit(store, "ip:a", windows, "m3", t0 + 10_000)).toEqual({
      allowed: false,
      retryAfterSeconds: 50,
    });
  });

  it("resets when the window ends", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 3; i++) await admit(store, "ip:a", windows, `m${i}`, t0);
    expect((await admit(store, "ip:a", windows, "x", t0 + MINUTE - 1)).allowed).toBe(false);
    expect((await admit(store, "ip:a", windows, "y", t0 + MINUTE)).allowed).toBe(true);
  });

  it("enforces the hourly limit across minute windows", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 10; i++) {
      expect((await admit(store, "ip:a", windows, `m${i}`, t0 + i * MINUTE)).allowed).toBe(true);
    }
    expect(await admit(store, "ip:a", windows, "m10", t0 + 10 * MINUTE)).toEqual({
      allowed: false,
      retryAfterSeconds: 50 * 60,
    });
  });

  it("does not record denied attempts, so they don't use other windows' budget", async () => {
    const store = new MemoryRateLimitStore();
    const tight: LimitWindow[] = [
      { limit: 3, windowMs: MINUTE },
      { limit: 4, windowMs: HOUR },
    ];
    for (let i = 0; i < 3; i++) await admit(store, "ip:a", tight, `m${i}`, t0);
    for (let i = 0; i < 5; i++) {
      expect((await admit(store, "ip:a", tight, `denied${i}`, t0 + 1)).allowed).toBe(false);
    }
    // Next minute: exactly one hourly slot remains (3 used, denials not counted).
    expect((await admit(store, "ip:a", tight, "a", t0 + MINUTE)).allowed).toBe(true);
    expect((await admit(store, "ip:a", tight, "b", t0 + MINUTE)).allowed).toBe(false);
  });

  it("counts distinct members: a member already counted is admitted again for free", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 3; i++) await admit(store, "ip:a", windows, `m${i}`, t0);
    expect(await admit(store, "ip:a", windows, "m1", t0)).toEqual({ allowed: true });
    expect((await admit(store, "ip:a", windows, "m3", t0)).allowed).toBe(false);
  });

  it("keeps buckets independent", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 3; i++) await admit(store, "ip:a", windows, `m${i}`, t0);
    expect(await admit(store, "ip:b", windows, "m0", t0)).toEqual({ allowed: true });
  });

  it("drops expired windows so memory does not grow without bound", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 100; i++) await admit(store, `ip:${i}`, windows, "m", t0);
    await admit(store, "ip:new", windows, "m", t0 + 2 * HOUR);
    expect(store.size()).toBe(2);
  });

  it("50 simultaneous distinct requests admit exactly the limit", async () => {
    const store = new MemoryRateLimitStore();
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) => admit(store, "ip:a", windows, `m${i}`, t0))
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(3);
    expect(
      results.filter((r) => !r.allowed).every((r) => !r.allowed && r.retryAfterSeconds === 60)
    ).toBe(true);
  });

  it("simultaneous requests with the same member are all admitted and counted once", async () => {
    const store = new MemoryRateLimitStore();
    const same = await Promise.all(
      Array.from({ length: 20 }, () => admit(store, "ip:a", windows, "k", t0))
    );
    expect(same.every((r) => r.allowed)).toBe(true);
    const others = await Promise.all(
      Array.from({ length: 10 }, (_, i) => admit(store, "ip:a", windows, `o${i}`, t0))
    );
    expect(others.filter((r) => r.allowed)).toHaveLength(2);
  });
});

describe("Upstash REST store", () => {
  function mockFetch(result: unknown) {
    const calls: { url: string; body: unknown; auth: string }[] = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({
        url,
        body: JSON.parse(String(init.body)),
        auth: (init.headers as Record<string, string>).Authorization!,
      });
      return new Response(JSON.stringify([{ result }]), { status: 200 });
    });
    return { calls, fetchMock: fetchMock as unknown as typeof fetch };
  }

  it("admits atomically with a single EVAL of the admission script", async () => {
    const { calls, fetchMock } = mockFetch([]);
    const store = new UpstashRateLimitStore("https://db.upstash.io/", "tok", fetchMock);
    const decision = await admit(store, "ip:a", windows, "m1", t0 + 10_000);
    expect(decision).toEqual({ allowed: true });
    expect(calls).toHaveLength(1);
    const minuteIndex = Math.floor(t0 / MINUTE);
    const hourIndex = Math.floor(t0 / HOUR);
    expect(calls[0]).toEqual({
      url: "https://db.upstash.io/pipeline",
      auth: "Bearer tok",
      body: [
        [
          "EVAL",
          ADMIT_SCRIPT,
          "2",
          `rl:{ip:a}:${MINUTE}:${minuteIndex}`,
          `rl:{ip:a}:${HOUR}:${hourIndex}`,
          "m1",
          "3",
          String((minuteIndex + 1) * MINUTE),
          "10",
          String((hourIndex + 1) * HOUR),
        ],
      ],
    });
  });

  it("maps denied windows from the script to Retry-After", async () => {
    const { fetchMock } = mockFetch([1, 2]);
    const store = new UpstashRateLimitStore("https://db.upstash.io", "tok", fetchMock);
    expect(await admit(store, "ip:a", windows, "m1", t0 + 10_000)).toEqual({
      allowed: false,
      retryAfterSeconds: 3590, // the longer (hourly) wait
    });
  });

  it("checks membership and capacity before adding, and only adds when every window allows", () => {
    expect(ADMIT_SCRIPT).toMatch(/SISMEMBER/);
    expect(ADMIT_SCRIPT).toMatch(/SCARD/);
    expect(ADMIT_SCRIPT.indexOf("SADD")).toBeGreaterThan(ADMIT_SCRIPT.lastIndexOf("SCARD"));
    expect(ADMIT_SCRIPT).toMatch(/PEXPIREAT/);
  });

  it("throws on HTTP and command errors so callers can decide how to fail", async () => {
    const http500 = vi.fn(
      async () => new Response("nope", { status: 500 })
    ) as unknown as typeof fetch;
    await expect(
      admit(
        new UpstashRateLimitStore("https://db.upstash.io", "tok", http500),
        "b",
        windows,
        "m",
        t0
      )
    ).rejects.toThrow(/Upstash/);
    const cmdError = vi.fn(
      async () => new Response(JSON.stringify([{ error: "NOSCRIPT" }]), { status: 200 })
    ) as unknown as typeof fetch;
    await expect(
      admit(
        new UpstashRateLimitStore("https://db.upstash.io", "tok", cmdError),
        "b",
        windows,
        "m",
        t0
      )
    ).rejects.toThrow(/NOSCRIPT/);
  });
});
