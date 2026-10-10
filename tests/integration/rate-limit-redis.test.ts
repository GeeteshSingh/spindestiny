import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { admit, type LimitWindow } from "@/lib/rate-limit/limiter";
import { UpstashRateLimitStore } from "@/lib/rate-limit/upstash-store";
import { redisCommand, upstashShim } from "./helpers/upstash-shim";

/**
 * The production Upstash store's atomic admission script, executed on a real Redis
 * (TEST_REDIS_URL) through a REST-to-RESP shim, under real concurrency.
 */
const redisUrl = process.env.TEST_REDIS_URL;
if (!redisUrl) {
  throw new Error(
    "TEST_REDIS_URL is required (e.g. redis://localhost:6380; start it with " +
      "`docker compose --profile test up -d redis-test`)."
  );
}

const MINUTE = 60_000;
const HOUR = 3_600_000;
const run = `test-${randomUUID()}`; // unique key prefix per run
const store = new UpstashRateLimitStore("http://shim", "token", upstashShim(redisUrl));
const now = Date.now();

afterAll(async () => {
  const keys = (await redisCommand(redisUrl, "KEYS", `rl:{${run}*`)) as string[];
  if (keys.length) await redisCommand(redisUrl, "DEL", ...keys);
});

const windowKey = (bucket: string, windowMs: number) =>
  `rl:{${bucket}}:${windowMs}:${Math.floor(now / windowMs)}`;

describe("Upstash admission script on real Redis", () => {
  it("50 simultaneous distinct requests admit exactly the limit", async () => {
    const bucket = `${run}:distinct`;
    const windows: LimitWindow[] = [{ limit: 3, windowMs: MINUTE }];
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) => admit(store, bucket, windows, `m${i}`, now))
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(3);
    expect(await redisCommand(redisUrl, "SCARD", windowKey(bucket, MINUTE))).toBe(3);
    const ttl = (await redisCommand(redisUrl, "PTTL", windowKey(bucket, MINUTE))) as number;
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(MINUTE);
  });

  it("control: a non-atomic check-then-add over the same harness does exceed the limit", async () => {
    // Proves the harness really interleaves concurrent requests, so the test above
    // would catch a non-atomic implementation.
    const key = windowKey(`${run}:control`, MINUTE);
    const naive = async (member: string) => {
      const count = (await redisCommand(redisUrl, "SCARD", key)) as number;
      if (count >= 3) return false;
      await redisCommand(redisUrl, "SADD", key, member);
      return true;
    };
    const results = await Promise.all(Array.from({ length: 50 }, (_, i) => naive(`m${i}`)));
    expect(results.filter(Boolean).length).toBeGreaterThan(3);
  });

  it("simultaneous requests with the same member are all admitted and counted once", async () => {
    const bucket = `${run}:same`;
    const windows: LimitWindow[] = [{ limit: 3, windowMs: MINUTE }];
    const results = await Promise.all(
      Array.from({ length: 20 }, () => admit(store, bucket, windows, "key", now))
    );
    expect(results.every((r) => r.allowed)).toBe(true);
    expect(await redisCommand(redisUrl, "SCARD", windowKey(bucket, MINUTE))).toBe(1);
  });

  it("checks every window atomically and records nothing when one window is full", async () => {
    const bucket = `${run}:multi`;
    const windows: LimitWindow[] = [
      { limit: 2, windowMs: MINUTE },
      { limit: 10, windowMs: HOUR },
    ];
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) => admit(store, bucket, windows, `m${i}`, now))
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(2);
    expect(await redisCommand(redisUrl, "SCARD", windowKey(bucket, MINUTE))).toBe(2);
    expect(await redisCommand(redisUrl, "SCARD", windowKey(bucket, HOUR))).toBe(2);
  });

  it("returns Retry-After for the window that is full", async () => {
    const bucket = `${run}:retry`;
    const windows: LimitWindow[] = [{ limit: 1, windowMs: MINUTE }];
    await admit(store, bucket, windows, "first", now);
    const denied = await admit(store, bucket, windows, "second", now);
    const windowEnd = (Math.floor(now / MINUTE) + 1) * MINUTE;
    expect(denied).toEqual({
      allowed: false,
      retryAfterSeconds: Math.ceil((windowEnd - now) / 1000),
    });
  });
});
