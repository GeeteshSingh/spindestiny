import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { clientIp, isCrossSiteRequest } from "@/lib/http/request";
import { admit } from "@/lib/rate-limit/limiter";
import type { RateLimitStore } from "@/lib/rate-limit/store";
import { logError } from "@/lib/server/log";
import { hashIp } from "@/lib/sessions/crypto";
import type { AnalyticsConfig } from "./config";
import {
  countryCode,
  deviceCategory,
  isBot,
  normalizePath,
  optedOut,
  referrerDomain,
  utmToken,
} from "./normalize";

/**
 * Page-view and share collection (ADR-035). Stores daily aggregate counters only: there
 * is no per-visit row, no identifier and nothing that links two page views together.
 * Always answers 204, whatever happens, so it reveals nothing and can't break a page.
 */

export const MAX_BODY_BYTES = 2048;
/** Distinct keys kept per day for open-ended dimensions; the rest count as "(other)". */
export const MAX_KEYS_PER_DAY = 200;
const WINDOWS = [{ limit: 120, windowMs: 60_000 }];
const OPEN_ENDED = new Set(["referrer", "source", "utm_source", "utm_medium", "utm_campaign"]);

const body = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("pageview"),
    path: z.string().max(300),
    /** True for the first page of a visit (arrived from outside the site, or directly). */
    entry: z.boolean(),
    referrer: z.string().max(2000).optional(),
    utm: z
      .strictObject({
        source: z.string().max(100).optional(),
        medium: z.string().max(100).optional(),
        campaign: z.string().max(100).optional(),
      })
      .optional(),
  }),
  z.strictObject({
    type: z.literal("share"),
    method: z.enum(["shared", "copied"]),
  }),
]);

export type CollectDeps = {
  db: PrismaClient;
  config: AnalyticsConfig;
  rateLimitStore: RateLimitStore;
  hmacSecret: string;
  now: () => Date;
  /** Our own hosts (referrals from them are internal navigation). */
  siteHosts: string[];
};

type Row = { dimension: string; key: string; views: number; entries: number };

export const utcDay = (d: Date) => d.toISOString().slice(0, 10);

/** Adds the rows to the day's counters in one statement (insert or increment). */
export async function increment(db: PrismaClient, day: string, rows: Row[]) {
  if (rows.length === 0) return;
  // Keep only the first occurrence of a (dimension, key): one statement can't touch a row twice.
  const seen = new Set<string>();
  const unique = rows.filter((r) => {
    const id = `${r.dimension}\u0000${r.key}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const values = unique.map(
    (r) => Prisma.sql`(${day}::date, ${r.dimension}, ${r.key}, ${r.views}, ${r.entries})`
  );
  await db.$executeRaw`
    INSERT INTO "AnalyticsDaily" ("day", "dimension", "key", "views", "entries")
    VALUES ${Prisma.join(values)}
    ON CONFLICT ("day", "dimension", "key") DO UPDATE SET
      "views" = "AnalyticsDaily"."views" + EXCLUDED."views",
      "entries" = "AnalyticsDaily"."entries" + EXCLUDED."entries"`;
}

/** Replaces new keys of open-ended dimensions with "(other)" once a day is full. */
async function capKeys(db: PrismaClient, day: string, rows: Row[]): Promise<Row[]> {
  const out: Row[] = [];
  for (const row of rows) {
    if (!OPEN_ENDED.has(row.dimension)) {
      out.push(row);
      continue;
    }
    const [existing, count] = await Promise.all([
      db.analyticsDaily.findUnique({
        where: {
          day_dimension_key: {
            day: new Date(`${day}T00:00:00Z`),
            dimension: row.dimension,
            key: row.key,
          },
        },
        select: { key: true },
      }),
      db.analyticsDaily.count({
        where: { day: new Date(`${day}T00:00:00Z`), dimension: row.dimension },
      }),
    ]);
    out.push(existing || count < MAX_KEYS_PER_DAY ? row : { ...row, key: "(other)" });
  }
  return out;
}

/** The counters one page view adds. Exported for tests. */
export function pageViewRows(input: {
  path: string;
  entry: boolean;
  referrer: string | null;
  utm: { source: string | null; medium: string | null; campaign: string | null };
  country: string | null;
  device: string;
}): Row[] {
  const e = input.entry ? 1 : 0;
  const rows: Row[] = [
    { dimension: "total", key: "all", views: 1, entries: e },
    { dimension: "page", key: input.path, views: 1, entries: e },
    { dimension: "country", key: input.country ?? "unknown", views: 1, entries: e },
    { dimension: "device", key: input.device, views: 1, entries: e },
  ];
  if (input.entry) {
    rows.push({ dimension: "landing", key: input.path, views: 1, entries: 1 });
    rows.push({ dimension: "referrer", key: input.referrer ?? "(direct)", views: 1, entries: 1 });
    // Same rule as session attribution, so visits and game sessions line up by channel.
    rows.push({
      dimension: "source",
      key: input.utm.source ?? input.referrer ?? "(direct)",
      views: 1,
      entries: 1,
    });
    if (input.utm.source)
      rows.push({ dimension: "utm_source", key: input.utm.source, views: 1, entries: 1 });
    if (input.utm.medium)
      rows.push({ dimension: "utm_medium", key: input.utm.medium, views: 1, entries: 1 });
    if (input.utm.campaign)
      rows.push({ dimension: "utm_campaign", key: input.utm.campaign, views: 1, entries: 1 });
  }
  return rows;
}

export type CollectOutcome =
  | "recorded"
  | "disabled"
  | "cross_site"
  | "opted_out"
  | "bot"
  | "invalid"
  | "ignored_path"
  | "rate_limited"
  | "error";

/** Handles one beacon. Returns what happened (for tests); the HTTP answer is always 204. */
export async function collect(request: NextRequest, deps: CollectDeps): Promise<CollectOutcome> {
  try {
    if (!deps.config.enabled) return "disabled";
    if (isCrossSiteRequest(request) || request.headers.get("origin") === null) return "cross_site";
    if (optedOut(request.headers)) return "opted_out";
    const ua = request.headers.get("user-agent");
    if (isBot(ua)) return "bot";

    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return "invalid";
    let parsed;
    try {
      parsed = body.safeParse(JSON.parse(text));
    } catch {
      return "invalid";
    }
    if (!parsed.success) return "invalid";

    const decision = await admit(
      deps.rateLimitStore,
      `analytics:${hashIp(deps.hmacSecret, clientIp(request))}`,
      WINDOWS,
      randomUUID(),
      deps.now().getTime()
    ).catch(() => ({ allowed: true as const }));
    if (!decision.allowed) return "rate_limited";

    const day = utcDay(deps.now());
    if (parsed.data.type === "share") {
      await increment(deps.db, day, [
        { dimension: "event", key: `share:${parsed.data.method}`, views: 1, entries: 0 },
      ]);
      return "recorded";
    }

    const path = normalizePath(parsed.data.path);
    if (!path) return "ignored_path";
    const ref = referrerDomain(parsed.data.referrer, deps.siteHosts);
    // A page reached from our own site is never the start of a visit.
    const entry = parsed.data.entry && ref !== "internal";
    const rows = pageViewRows({
      path,
      entry,
      referrer: ref === "internal" ? null : ref,
      utm: {
        source: utmToken(parsed.data.utm?.source),
        medium: utmToken(parsed.data.utm?.medium),
        campaign: utmToken(parsed.data.utm?.campaign),
      },
      country: countryCode(request.headers, deps.config.countryHeader),
      device: deviceCategory(ua, request.headers.get("sec-ch-ua-mobile")),
    });
    await increment(deps.db, day, await capKeys(deps.db, day, rows));
    return "recorded";
  } catch (error) {
    logError("analytics_collect_failed", {}, error);
    return "error";
  }
}

/** Retention: deletes daily counters and clears session attribution past the window. */
export async function cleanupAnalytics(db: PrismaClient, now: Date, retentionDays: number) {
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000);
  const counters = await db.analyticsDaily.deleteMany({
    where: { day: { lt: new Date(`${utcDay(cutoff)}T00:00:00Z`) } },
  });
  const sessions = await db.generationSession.updateMany({
    where: {
      createdAt: { lt: cutoff },
      OR: [{ source: { not: null } }, { country: { not: null } }],
    },
    data: { source: null, medium: null, campaign: null, country: null },
  });
  return { countersDeleted: counters.count, attributionCleared: sessions.count };
}
