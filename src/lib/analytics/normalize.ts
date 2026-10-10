/**
 * Turns raw request data into the small, fixed vocabulary analytics stores (ADR-035).
 * Everything unknown collapses to a bucket; nothing free-form or identifying survives.
 */

export type Device = "mobile" | "tablet" | "desktop";

/** Public routes, in canonical form. Everything else is "(other)"; admin/API are never counted. */
const STATIC_ROUTES = new Set([
  "/",
  "/spin",
  "/leaderboards",
  "/leaderboards/heroes",
  "/leaderboards/villains",
  "/how-it-works",
  "/about",
  "/contact",
  "/privacy-policy",
  "/privacy-choices",
  "/cookie-policy",
  "/terms",
  "/refund-policy",
  "/accessibility",
]);

/** Canonical route for a path, or null when it must not be counted. */
export function normalizePath(path: unknown): string | null {
  if (typeof path !== "string" || path.length > 300 || !path.startsWith("/")) return null;
  const clean = (path.split(/[?#]/)[0] ?? "/").replace(/\/+$/, "") || "/";
  if (/^\/(admin|api)(\/|$)/.test(clean)) return null;
  if (/^\/characters\/[0-9a-z]{12}$/.test(clean)) return "/characters/:id";
  return STATIC_ROUTES.has(clean) ? clean : "(other)";
}

const DOMAIN = /^[a-z0-9.-]{1,100}$/;

/**
 * The referring site's domain, "internal" for our own site, or null when there is none.
 * Only the host is kept: never the path or query (they can carry personal data).
 */
export function referrerDomain(referrer: unknown, siteHosts: string[]): string | "internal" | null {
  if (typeof referrer !== "string" || referrer.length === 0 || referrer.length > 2000) return null;
  let host: string;
  try {
    const url = new URL(referrer);
    if (!["http:", "https:", "android-app:"].includes(url.protocol)) return null;
    host = url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  if (!host || !DOMAIN.test(host)) return null;
  if (siteHosts.includes(host) || host === "localhost" || host === "127.0.0.1") return "internal";
  return host;
}

const TOKEN = /^[a-z0-9._-]{1,40}$/;

/** A UTM value as a short lowercase token, or null. */
export function utmToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase().replace(/\s+/g, "-");
  return TOKEN.test(v) ? v : null;
}

const BOT =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|embedly|headless|lighthouse|curl|wget|python|node-fetch|axios|go-http/i;

export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOT.test(userAgent);
}

/** Device category only; the user agent itself is never stored. */
export function deviceCategory(userAgent: string | null, mobileHint: string | null): Device {
  if (mobileHint === "?1") return "mobile";
  const ua = userAgent ?? "";
  if (/iPad|Tablet|PlayBook|Silk|Kindle|(Android(?!.*Mobile))/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) return "mobile";
  return "desktop";
}

/** Visitor asked not to be tracked (Do Not Track or Global Privacy Control). */
export function optedOut(headers: Headers): boolean {
  return headers.get("dnt") === "1" || headers.get("sec-gpc") === "1";
}

/** ISO country code from the trusted platform header only; "unknown" otherwise. */
export function countryCode(headers: Headers, trustedHeader: string | null): string | null {
  if (!trustedHeader) return null;
  const value = headers.get(trustedHeader)?.trim().toUpperCase();
  return value && /^[A-Z]{2}$/.test(value) && value !== "XX" && value !== "T1" ? value : null;
}

export type Attribution = { source: string; medium: string; campaign: string | null };

/**
 * Where a visit came from: utm_source wins, then the referring domain, else direct.
 * Medium: utm_medium, else "referral" for a referring site, else "(none)".
 */
export function attribution(input: {
  referrer: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
}): Attribution {
  const utmSource = utmToken(input.utmSource);
  return {
    source: utmSource ?? input.referrer ?? "(direct)",
    medium: utmToken(input.utmMedium) ?? (input.referrer ? "referral" : "(none)"),
    campaign: utmToken(input.utmCampaign),
  };
}

/** Parses the session-start attribution header (`source=…&medium=…&campaign=…`). */
export function parseAttributionHeader(value: string | null): Attribution | null {
  if (!value || value.length > 300) return null;
  const params = new URLSearchParams(value);
  const raw = params.get("source")?.trim().toLowerCase() ?? null;
  // Same vocabulary as the page-view "source" dimension: "(direct)", a domain or a UTM token.
  const source = raw === "(direct)" ? raw : raw !== null && DOMAIN.test(raw) ? raw : utmToken(raw);
  if (!source) return null;
  const medium = params.get("medium");
  return {
    source,
    medium: medium === "(none)" ? "(none)" : (utmToken(medium) ?? "(none)"),
    campaign: utmToken(params.get("campaign")),
  };
}
