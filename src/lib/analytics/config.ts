/**
 * Owner analytics configuration (ADR-035). Server-only: never read in client code.
 *
 * - `ANALYTICS_ENABLED=true` switches it on. Anything else (including unset) means
 *   nothing is collected, no beacon is rendered and no attribution is stored, so it
 *   stays off until the privacy disclosure is approved.
 * - Country comes only from a header the hosting platform sets: `x-vercel-ip-country`
 *   when running on Vercel (`VERCEL=1`), or the header named in
 *   `ANALYTICS_COUNTRY_HEADER` when you know your proxy sets it (e.g. `cf-ipcountry`
 *   behind Cloudflare). Never from an arbitrary client header.
 * - `ANALYTICS_RETENTION_DAYS` (default 400, 30–800) bounds how long daily counters and
 *   session attribution are kept.
 */

export type AnalyticsConfig = {
  enabled: boolean;
  countryHeader: string | null;
  retentionDays: number;
};

const HEADER_NAME = /^[a-z][a-z0-9-]{1,60}$/;

export function analyticsConfig(
  env: Record<string, string | undefined> = process.env
): AnalyticsConfig {
  const configured = env.ANALYTICS_COUNTRY_HEADER?.trim().toLowerCase();
  const countryHeader =
    configured && HEADER_NAME.test(configured)
      ? configured
      : env.VERCEL === "1"
        ? "x-vercel-ip-country"
        : null;
  const days = Number(env.ANALYTICS_RETENTION_DAYS ?? 400);
  return {
    enabled: env.ANALYTICS_ENABLED === "true",
    countryHeader,
    retentionDays: Number.isInteger(days) && days >= 30 && days <= 800 ? days : 400,
  };
}
