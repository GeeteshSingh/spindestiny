import type { PrismaClient } from "@prisma/client";
import { RETENTION_AFTER_EXPIRY_MS, RESUME_WINDOW_MS } from "@/lib/sessions/service";
import type { AnalyticsConfig } from "./config";
import { utcDay } from "./collector";

/**
 * The owner's analytics report (ADR-035), read only by the admin page after
 * `requireAdmin()`. There is deliberately no API route for it.
 *
 * Sources:
 * - page traffic: the aggregate daily counters (`AnalyticsDaily`);
 * - spin starts: `GenerationSession` rows (authoritative, one per new session; resumes
 *   and retries never create a second one);
 * - completions: `Character.completedAt` (authoritative, set once).
 */

export const RANGES = [7, 30, 90, 365] as const;
export type RangeDays = (typeof RANGES)[number];

export function parseRange(value: unknown): RangeDays {
  const n = Number(value);
  return (RANGES as readonly number[]).includes(n) ? (n as RangeDays) : 30;
}

/** Unfinished sessions are deleted this long after they start (Phase 3 retention). */
export const SESSION_HISTORY_DAYS = Math.floor(
  (RESUME_WINDOW_MS + RETENTION_AFTER_EXPIRY_MS) / 86_400_000
);

export type Row = { key: string; views: number; entries: number };
export type DayPoint = {
  day: string;
  views: number;
  visits: number;
  spinStarts: number;
  completions: number;
  shares: number;
};
export type ChannelRow = {
  source: string;
  visits: number;
  spinStarts: number;
  completions: number;
};

export type AnalyticsReport = {
  enabled: boolean;
  countryAvailable: boolean;
  days: RangeDays;
  from: string;
  to: string;
  totals: {
    views: number;
    visits: number;
    spinStarts: number;
    completions: number;
    shares: number;
    characterPageViews: number;
    characterPageVisits: number;
  };
  series: DayPoint[];
  countries: Row[];
  referrers: Row[];
  landings: Row[];
  pages: Row[];
  devices: Row[];
  utmSources: Row[];
  utmMediums: Row[];
  utmCampaigns: Row[];
  channels: ChannelRow[];
  notes: string[];
};

const dayStart = (iso: string) => new Date(`${iso}T00:00:00Z`);

export async function analyticsReport(
  db: PrismaClient,
  config: Pick<AnalyticsConfig, "enabled" | "countryHeader">,
  options: { days: RangeDays; now: Date }
): Promise<AnalyticsReport> {
  const to = utcDay(options.now);
  const fromDate = new Date(dayStart(to).getTime() - (options.days - 1) * 86_400_000);
  const from = utcDay(fromDate);
  const end = new Date(dayStart(to).getTime() + 86_400_000);

  const [counters, starts, completions, channelStarts] = await Promise.all([
    db.analyticsDaily.findMany({ where: { day: { gte: fromDate, lt: end } } }),
    db.$queryRaw<{ day: Date; n: bigint }[]>`
      SELECT date_trunc('day', "createdAt")::date AS day, count(*) AS n
      FROM "GenerationSession" WHERE "createdAt" >= ${fromDate} AND "createdAt" < ${end}
      GROUP BY 1`,
    db.$queryRaw<{ day: Date; n: bigint }[]>`
      SELECT date_trunc('day', "completedAt")::date AS day, count(*) AS n
      FROM "Character" WHERE "completedAt" >= ${fromDate} AND "completedAt" < ${end}
      GROUP BY 1`,
    db.$queryRaw<{ source: string | null; started: bigint; completed: bigint }[]>`
      SELECT s."source", count(*) AS started, count(c."completedAt") AS completed
      FROM "GenerationSession" s LEFT JOIN "Character" c ON c."sessionId" = s."id"
      WHERE s."createdAt" >= ${fromDate} AND s."createdAt" < ${end}
      GROUP BY 1`,
  ]);

  const series = new Map<string, DayPoint>();
  for (let t = fromDate.getTime(); t < end.getTime(); t += 86_400_000) {
    const day = utcDay(new Date(t));
    series.set(day, { day, views: 0, visits: 0, spinStarts: 0, completions: 0, shares: 0 });
  }
  const sums = new Map<string, Map<string, Row>>();
  for (const c of counters) {
    const day = utcDay(c.day);
    const point = series.get(day);
    if (c.dimension === "total" && point) {
      point.views += c.views;
      point.visits += c.entries;
    }
    if (c.dimension === "event" && c.key.startsWith("share:") && point) point.shares += c.views;
    const table = sums.get(c.dimension) ?? new Map<string, Row>();
    const row = table.get(c.key) ?? { key: c.key, views: 0, entries: 0 };
    row.views += c.views;
    row.entries += c.entries;
    table.set(c.key, row);
    sums.set(c.dimension, table);
  }
  for (const s of starts) {
    const point = series.get(utcDay(s.day));
    if (point) point.spinStarts = Number(s.n);
  }
  for (const s of completions) {
    const point = series.get(utcDay(s.day));
    if (point) point.completions = Number(s.n);
  }

  const top = (dimension: string, by: "entries" | "views" = "views", limit = 20) =>
    [...(sums.get(dimension)?.values() ?? [])]
      .sort((a, b) => b[by] - a[by] || b.views - a.views || a.key.localeCompare(b.key))
      .slice(0, limit);

  const points = [...series.values()];
  const total = (k: keyof Omit<DayPoint, "day">) => points.reduce((n, p) => n + p[k], 0);
  const characterPage = sums.get("page")?.get("/characters/:id");

  // Channels: visits and game sessions keyed by the same source rule (UTM source, else
  // referring domain, else "(direct)"), so the columns line up.
  const channelMap = new Map<string, ChannelRow>();
  const channel = (source: string) => {
    const row = channelMap.get(source) ?? { source, visits: 0, spinStarts: 0, completions: 0 };
    channelMap.set(source, row);
    return row;
  };
  for (const r of sums.get("source")?.values() ?? []) channel(r.key).visits += r.entries;
  for (const s of channelStarts) {
    const row = channel(s.source ?? "(not recorded)");
    row.spinStarts += Number(s.started);
    row.completions += Number(s.completed);
  }

  const notes: string[] = [];
  if (!config.enabled)
    notes.push(
      "Analytics collection is off (ANALYTICS_ENABLED is not true). Game numbers still show; traffic numbers stay at zero."
    );
  if (!config.countryHeader)
    notes.push(
      "Country isn't available on this host (no trusted platform header), so visits count as “unknown”."
    );
  if (options.days > SESSION_HISTORY_DAYS)
    notes.push(
      `Spin starts older than about ${SESSION_HISTORY_DAYS} days include only sessions that finished: unfinished sessions are deleted after that (privacy retention). Completions are complete.`
    );

  return {
    enabled: config.enabled,
    countryAvailable: config.countryHeader !== null,
    days: options.days,
    from,
    to,
    totals: {
      views: total("views"),
      visits: total("visits"),
      spinStarts: total("spinStarts"),
      completions: total("completions"),
      shares: total("shares"),
      characterPageViews: characterPage?.views ?? 0,
      characterPageVisits: characterPage?.entries ?? 0,
    },
    series: points,
    countries: top("country", "entries", 50),
    referrers: top("referrer", "entries"),
    landings: top("landing", "entries"),
    pages: top("page", "views"),
    devices: top("device", "entries"),
    utmSources: top("utm_source", "entries"),
    utmMediums: top("utm_medium", "entries"),
    utmCampaigns: top("utm_campaign", "entries"),
    channels: [...channelMap.values()]
      .sort(
        (a, b) =>
          b.visits - a.visits || b.spinStarts - a.spinStarts || a.source.localeCompare(b.source)
      )
      .slice(0, 25),
    notes,
  };
}
