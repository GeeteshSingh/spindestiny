import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  MAX_KEYS_PER_DAY,
  cleanupAnalytics,
  collect,
  type CollectDeps,
} from "@/lib/analytics/collector";
import type { AnalyticsConfig } from "@/lib/analytics/config";
import { analyticsReport } from "@/lib/analytics/report";
import { createApi, SESSION_COOKIE } from "@/lib/api/handlers";
import { runCleanup } from "@/lib/cron/handler";
import { cryptoRandom } from "@/lib/generation/random";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { loadServerConfig } from "@/lib/server/config";
import { createTestDatabase } from "./helpers/database";

/** Owner analytics (ADR-035): collection, attribution, report, retention, failure safety. */

const ORIGIN = "http://localhost:3000";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148";
const ON: AnalyticsConfig = {
  enabled: true,
  countryHeader: "x-vercel-ip-country",
  retentionDays: 400,
};
const config = loadServerConfig({ NODE_ENV: "test" });

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let clock: { now: Date };
let deps: CollectDeps;
const savedEnv = { ...process.env };

beforeAll(async () => {
  testDb = await createTestDatabase();
});
afterAll(async () => {
  await testDb?.drop();
});
beforeEach(async () => {
  await testDb.prisma.$executeRawUnsafe(
    'TRUNCATE "AnalyticsDaily", "Character", "GenerationSession" CASCADE'
  );
  clock = { now: new Date("2026-10-11T10:00:00.000Z") };
  deps = {
    db: testDb.prisma,
    config: ON,
    rateLimitStore: new MemoryRateLimitStore(),
    hmacSecret: config.hmacSecret,
    now: () => clock.now,
    siteHosts: ["localhost", "spindestiny.example"],
  };
});
afterEach(() => {
  process.env = { ...savedEnv };
});

function beacon(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`${ORIGIN}/api/analytics/collect`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "content-type": "application/json",
      "user-agent": UA,
      "x-real-ip": "203.0.113.9",
      "x-vercel-ip-country": "IN",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const counters = async () =>
  (
    await testDb.prisma.analyticsDaily.findMany({ orderBy: [{ dimension: "asc" }, { key: "asc" }] })
  ).map((r) => `${r.dimension}:${r.key}=${r.views}/${r.entries}`);
const view = (path: string, extra: object = {}) => ({
  type: "pageview",
  path,
  entry: false,
  ...extra,
});

describe("collection", () => {
  it("stores only aggregate counters for an entry and a follow-up page view", async () => {
    expect(
      await collect(
        beacon(
          view("/", {
            entry: true,
            referrer: "https://www.reddit.com/r/x?user=me",
            utm: { source: "Reddit", campaign: "Launch" },
          })
        ),
        deps
      )
    ).toBe("recorded");
    expect(await collect(beacon(view("/spin")), deps)).toBe("recorded");
    expect(await counters()).toEqual([
      "country:IN=2/1",
      "device:mobile=2/1",
      "landing:/=1/1",
      "page:/=1/1",
      "page:/spin=1/0",
      "referrer:reddit.com=1/1",
      "source:reddit=1/1",
      "total:all=2/1",
      "utm_campaign:launch=1/1",
      "utm_source:reddit=1/1",
    ]);
    const raw = JSON.stringify(await testDb.prisma.analyticsDaily.findMany());
    expect(raw).not.toMatch(/203\.0\.113\.9|iPhone|user=me|r\/x/);
  });

  it("a page reached from our own site is never a visit; character pages collapse to one route", async () => {
    await collect(
      beacon(
        view("/characters/abc123def456", {
          entry: true,
          referrer: "https://spindestiny.example/leaderboards",
        })
      ),
      deps
    );
    expect(await counters()).toEqual([
      "country:IN=1/0",
      "device:mobile=1/0",
      "page:/characters/:id=1/0",
      "total:all=1/0",
    ]);
  });

  it("records nothing when disabled, cross-site, without Origin, opted out, from a bot, invalid or for admin pages", async () => {
    const cases: [ReturnType<typeof beacon>, CollectDeps, string][] = [
      [beacon(view("/")), { ...deps, config: { ...ON, enabled: false } }, "disabled"],
      [beacon(view("/"), { origin: "https://evil.example" }), deps, "cross_site"],
      [beacon(view("/"), { "sec-fetch-site": "cross-site" }), deps, "cross_site"],
      [
        new NextRequest(`${ORIGIN}/api/analytics/collect`, {
          method: "POST",
          headers: { "user-agent": UA },
          body: JSON.stringify(view("/")),
        }),
        deps,
        "cross_site",
      ],
      [beacon(view("/"), { dnt: "1" }), deps, "opted_out"],
      [beacon(view("/"), { "sec-gpc": "1" }), deps, "opted_out"],
      [beacon(view("/"), { "user-agent": "Googlebot/2.1" }), deps, "bot"],
      [beacon("not json"), deps, "invalid"],
      [beacon({ type: "pageview", path: "/", entry: false, password: "x" }), deps, "invalid"],
      [beacon(JSON.stringify(view("/", { referrer: "x".repeat(3000) }))), deps, "invalid"],
      [beacon(view("/admin/analytics")), deps, "ignored_path"],
    ];
    for (const [request, d, outcome] of cases) expect(await collect(request, d)).toBe(outcome);
    expect(await counters()).toEqual([]);
  });

  it("counts shares as events", async () => {
    await collect(beacon({ type: "share", method: "copied" }), deps);
    await collect(beacon({ type: "share", method: "copied" }), deps);
    expect(await counters()).toEqual(["event:share:copied=2/0"]);
  });

  it("caps distinct referrers per day and rate-limits a flood", async () => {
    await testDb.prisma.analyticsDaily.createMany({
      data: Array.from({ length: MAX_KEYS_PER_DAY }, (_, i) => ({
        day: new Date("2026-10-11T00:00:00Z"),
        dimension: "referrer",
        key: `site${i}.example`,
        views: 1,
        entries: 1,
      })),
    });
    await collect(beacon(view("/", { entry: true, referrer: "https://brand-new.example/" })), deps);
    await collect(beacon(view("/", { entry: true, referrer: "https://site3.example/" })), deps);
    const refs = await testDb.prisma.analyticsDaily.findMany({
      where: {
        dimension: "referrer",
        key: { in: ["(other)", "brand-new.example", "site3.example"] },
      },
    });
    expect(refs.map((r) => `${r.key}=${r.entries}`).sort()).toEqual([
      "(other)=1",
      "site3.example=2",
    ]);

    const outcomes = [];
    for (let i = 0; i < 125; i++)
      outcomes.push(await collect(beacon(view("/about"), { "x-real-ip": "198.51.100.1" }), deps));
    expect(outcomes.filter((o) => o === "recorded")).toHaveLength(120);
    expect(outcomes.at(-1)).toBe("rate_limited");
  });

  it("a database failure is swallowed: no exception reaches the page", async () => {
    const broken = {
      $executeRaw: () => Promise.reject(new Error("db down")),
      analyticsDaily: {
        findUnique: () => Promise.reject(new Error("db down")),
        count: () => Promise.reject(new Error("db down")),
      },
    } as unknown as PrismaClient;
    await expect(
      collect(beacon(view("/", { entry: true })), { ...deps, db: broken })
    ).resolves.toBe("error");
  });
});

describe("game attribution and the funnel", () => {
  const game = () =>
    createApi({
      db: testDb.prisma,
      config,
      rateLimitStore: new MemoryRateLimitStore(),
      now: () => clock.now,
      rng: cryptoRandom,
      rules: rulesV2,
    });
  const start = (
    api: ReturnType<typeof game>,
    headers: Record<string, string> = {},
    key = randomUUID(),
    cookie?: string
  ) =>
    api.startSession(
      new NextRequest(`${ORIGIN}/api/sessions`, {
        method: "POST",
        body: JSON.stringify({ playerName: "Test Player" }),
        headers: {
          origin: ORIGIN,
          "idempotency-key": key,
          "x-vercel-ip-country": "IN",
          ...(cookie ? { cookie } : {}),
          ...headers,
        },
      })
    );
  const complete = (api: ReturnType<typeof game>, cookie: string) =>
    api.complete(
      new NextRequest(`${ORIGIN}/api/sessions/current/complete`, {
        method: "POST",
        headers: { origin: ORIGIN, cookie },
      })
    );

  // A fresh API (and rate-limit store) per start: the game limits new sessions per IP.
  it("stores the visit's source with a new session only when analytics is enabled", async () => {
    process.env.ANALYTICS_ENABLED = "true";
    process.env.VERCEL = "1";
    expect(
      (
        await start(game(), {
          "x-sd-attribution": "source=Instagram.com&medium=referral&campaign=Launch",
        })
      ).status
    ).toBe(201);
    let s = await testDb.prisma.generationSession.findFirstOrThrow();
    expect(s).toMatchObject({
      source: "instagram.com",
      medium: "referral",
      campaign: "launch",
      country: "IN",
    });

    // Junk or opted-out: still a normal game, just no attribution.
    await testDb.prisma.$executeRawUnsafe('TRUNCATE "Character", "GenerationSession" CASCADE');
    expect((await start(game(), { "x-sd-attribution": "source=<script>" })).status).toBe(201);
    expect(
      (await start(game(), { "x-sd-attribution": "source=reddit.com", dnt: "1" })).status
    ).toBe(201);
    expect((await testDb.prisma.generationSession.findMany()).map((x) => x.source)).toEqual([
      null,
      null,
    ]);

    // Disabled: nothing stored, even with a header; country never from an untrusted host.
    process.env.ANALYTICS_ENABLED = "false";
    await testDb.prisma.$executeRawUnsafe('TRUNCATE "Character", "GenerationSession" CASCADE');
    await start(game(), { "x-sd-attribution": "source=reddit.com" });
    s = await testDb.prisma.generationSession.findFirstOrThrow();
    expect([s.source, s.country]).toEqual([null, null]);
    process.env.ANALYTICS_ENABLED = "true";
    delete process.env.VERCEL;
    await testDb.prisma.$executeRawUnsafe('TRUNCATE "Character", "GenerationSession" CASCADE');
    await start(game(), { "x-sd-attribution": "source=reddit.com" });
    s = await testDb.prisma.generationSession.findFirstOrThrow();
    expect([s.source, s.country]).toEqual(["reddit.com", null]);
  });

  it("report: totals, daily series, funnel and channels without double counting", async () => {
    process.env.ANALYTICS_ENABLED = "true";
    const api = game();
    // Traffic: 3 visits from instagram, 1 direct; 6 page views.
    for (let i = 0; i < 3; i++)
      await collect(
        beacon(view("/", { entry: true, referrer: "https://instagram.com/" }), {
          "x-real-ip": `198.51.100.${i}`,
        }),
        deps
      );
    await collect(beacon(view("/spin", { entry: true })), deps);
    await collect(beacon(view("/spin")), deps);
    await collect(
      beacon(view("/characters/abc123def456", { entry: true, referrer: "https://wa.me/" })),
      deps
    );
    await collect(beacon({ type: "share", method: "shared" }), deps);
    // Game: two sessions from instagram (one completed, resumed and retried), one direct.
    const key = randomUUID();
    const first = await start(
      api,
      { "x-sd-attribution": "source=instagram.com&medium=referral" },
      key
    );
    const cookie = `${SESSION_COOKIE}=${first.cookies.get(SESSION_COOKIE)!.value}`;
    await start(api, { "x-sd-attribution": "source=instagram.com&medium=referral" }, key); // retry: same session
    await start(api, {}, randomUUID(), cookie); // resume: same session
    await complete(api, cookie);
    const done = await testDb.prisma.character.findFirstOrThrow();
    if (done.alignment === "ANTIHERO")
      await api.antiheroPath(
        new NextRequest(`${ORIGIN}/api/sessions/current/antihero-path`, {
          method: "POST",
          headers: { origin: ORIGIN, cookie, "content-type": "application/json" },
          body: '{"path":"save"}',
        })
      );
    await start(api, { "x-sd-attribution": "source=instagram.com&medium=referral" });
    await start(api, { "x-sd-attribution": "source=(direct)&medium=(none)" });
    // Outside the range: yesterday-minus-40 days, never counted in a 30-day report.
    await testDb.prisma.analyticsDaily.create({
      data: {
        day: new Date("2026-08-01T00:00:00Z"),
        dimension: "total",
        key: "all",
        views: 999,
        entries: 999,
      },
    });

    const report = await analyticsReport(
      testDb.prisma,
      { enabled: true, countryHeader: null },
      { days: 30, now: clock.now }
    );
    expect(report.totals).toEqual({
      views: 6,
      visits: 5,
      spinStarts: 3,
      completions: 1,
      shares: 1,
      characterPageViews: 1,
      characterPageVisits: 1,
    });
    expect(report.series).toHaveLength(30);
    expect(report.series.at(-1)).toMatchObject({
      day: "2026-10-11",
      views: 6,
      visits: 5,
      spinStarts: 3,
      completions: 1,
      shares: 1,
    });
    expect(report.channels.find((c) => c.source === "instagram.com")).toEqual({
      source: "instagram.com",
      visits: 3,
      spinStarts: 2,
      completions: 1,
    });
    expect(report.channels.find((c) => c.source === "(direct)")).toEqual({
      source: "(direct)",
      visits: 1,
      spinStarts: 1,
      completions: 0,
    });
    expect(report.channels.find((c) => c.source === "wa.me")?.visits).toBe(1);
    expect(report.countries).toEqual([{ key: "IN", views: 6, entries: 5 }]);
    expect(report.notes.join(" ")).toMatch(/Country isn't available/);
    expect(report.referrers.map((r) => r.key)).toEqual(["instagram.com", "(direct)", "wa.me"]);
  });

  it("missing country data shows as unknown; long ranges explain the session-retention gap", async () => {
    await collect(beacon(view("/", { entry: true }), { "x-vercel-ip-country": "" }), deps);
    const report = await analyticsReport(
      testDb.prisma,
      { enabled: false, countryHeader: "x-vercel-ip-country" },
      { days: 90, now: clock.now }
    );
    expect(report.countries).toEqual([{ key: "unknown", views: 1, entries: 1 }]);
    expect(report.notes.join(" ")).toMatch(/collection is off/);
    expect(report.notes.join(" ")).toMatch(/Spin starts older than about 37 days/);
    expect(report.series).toHaveLength(90);
  });
});

describe("retention", () => {
  it("deletes old counters and clears old session attribution; the cron runs it", async () => {
    await testDb.prisma.analyticsDaily.createMany({
      data: [
        {
          day: new Date("2025-01-01T00:00:00Z"),
          dimension: "total",
          key: "all",
          views: 5,
          entries: 2,
        },
        {
          day: new Date("2026-10-01T00:00:00Z"),
          dimension: "total",
          key: "all",
          views: 7,
          entries: 3,
        },
      ],
    });
    const old = await testDb.prisma.generationSession.create({
      data: {
        tokenHash: randomUUID(),
        createdAt: new Date("2025-01-01T00:00:00Z"),
        expiresAt: new Date("2025-01-08T00:00:00Z"),
        status: "COMPLETED",
        source: "reddit.com",
        medium: "referral",
        country: "IN",
      },
    });
    expect(await cleanupAnalytics(testDb.prisma, clock.now, 400)).toEqual({
      countersDeleted: 1,
      attributionCleared: 1,
    });
    expect(
      await testDb.prisma.generationSession.findUniqueOrThrow({ where: { id: old.id } })
    ).toMatchObject({ source: null, medium: null, country: null, status: "COMPLETED" });
    const res = await runCleanup(
      new NextRequest(`${ORIGIN}/api/cron/cleanup`, {
        headers: { authorization: `Bearer ${"s".repeat(40)}` },
      }),
      {
        db: testDb.prisma,
        secret: "s".repeat(40),
        now: () => clock.now,
        store: null,
        analyticsRetentionDays: 400,
      }
    );
    expect((await res.json()).analytics).toEqual({ countersDeleted: 0, attributionCleared: 0 });
  });

  it("rejects bad values at the database level", async () => {
    await expect(
      testDb.prisma.analyticsDaily.create({ data: { day: new Date(), dimension: "ip", key: "x" } })
    ).rejects.toThrow();
    await expect(
      testDb.prisma.generationSession.create({
        data: { tokenHash: randomUUID(), expiresAt: new Date(), country: "India" },
      })
    ).rejects.toThrow();
  });
});
