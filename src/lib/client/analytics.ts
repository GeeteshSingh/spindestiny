/**
 * Browser side of owner analytics (ADR-035). Active only after `initAnalytics()`, which
 * the server renders only when analytics is enabled.
 *
 * Nothing is written to cookies, localStorage, sessionStorage or IndexedDB. The landing
 * referrer and UTM tags are kept in memory for this page load only, so attribution is
 * lost on a full reload and nothing links one visit to another.
 */

type Utm = { source?: string; medium?: string; campaign?: string };

const ENDPOINT = "/api/analytics/collect";
let enabled = false;
let firstView = true;
let landing: { referrer: string; utm: Utm } | null = null;

/** Test helper: back to the initial state. */
export function resetAnalyticsForTests() {
  enabled = false;
  firstView = true;
  landing = null;
}

export function initAnalytics(
  loc: Pick<Location, "search"> = window.location,
  referrer = document.referrer
) {
  if (enabled) return;
  enabled = true;
  const params = new URLSearchParams(loc.search);
  const utm: Utm = {};
  for (const key of ["source", "medium", "campaign"] as const) {
    const value = params.get(`utm_${key}`);
    if (value) utm[key] = value.slice(0, 100);
  }
  landing = { referrer, utm };
}

function send(payload: object) {
  try {
    const json = JSON.stringify(payload);
    if (
      typeof navigator !== "undefined" &&
      navigator.sendBeacon?.(ENDPOINT, new Blob([json], { type: "application/json" }))
    )
      return;
    void fetch(ENDPOINT, {
      method: "POST",
      body: json,
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Analytics must never affect the page.
  }
}

export function trackPageView(path: string) {
  if (!enabled || path.startsWith("/admin")) return;
  const entry = firstView;
  firstView = false;
  send(
    entry && landing
      ? { type: "pageview", path, entry, referrer: landing.referrer || undefined, utm: landing.utm }
      : { type: "pageview", path, entry }
  );
}

export function trackShare(method: "shared" | "copied") {
  if (enabled) send({ type: "share", method });
}

/** `source=…&medium=…&campaign=…` for the session-start request, or null when off. */
export function attributionHeader(
  host: string = typeof window === "undefined" ? "" : window.location.hostname
): string | null {
  if (!enabled || !landing) return null;
  let referrerHost: string | null = null;
  try {
    const h = new URL(landing.referrer).hostname.toLowerCase().replace(/^www\./, "");
    if (h && h !== host.replace(/^www\./, "")) referrerHost = h;
  } catch {
    // No or invalid referrer: direct.
  }
  const params = new URLSearchParams();
  params.set("source", landing.utm.source ?? referrerHost ?? "(direct)");
  params.set("medium", landing.utm.medium ?? (referrerHost ? "referral" : "(none)"));
  if (landing.utm.campaign) params.set("campaign", landing.utm.campaign);
  return params.toString();
}
