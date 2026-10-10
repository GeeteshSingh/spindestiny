/**
 * Content Security Policy and security headers (Phase 8, ADR-029). Static (no nonces):
 * Next.js inlines its bootstrap scripts, so `script-src` needs 'unsafe-inline'; React's
 * escaping and strict input validation are the primary XSS defences. Extra origins (ads in
 * Phase 9, video storage later) are added through configuration, never ad hoc.
 */

export type CspOptions = {
  production: boolean;
  /**
   * The site is served over HTTPS (NEXT_PUBLIC_SITE_URL is https). Only then are HSTS and
   * upgrade-insecure-requests sent: a local `npm start` on http://localhost must not pin
   * HSTS to localhost or upgrade its own asset requests.
   */
  https?: boolean;
  /** Extra script and frame origins for an ad network, only when ads are enabled. */
  adOrigins?: string[];
  /** Extra media origins (e.g. video storage for the admin reel preview). */
  mediaOrigins?: string[];
};

export function buildCsp({
  production,
  https = false,
  adOrigins = [],
  mediaOrigins = [],
}: CspOptions): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(production ? [] : ["'unsafe-eval'"]),
      ...adOrigins,
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...adOrigins],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...(production ? [] : ["ws:"]), ...adOrigins],
    "media-src": ["'self'", "blob:", ...mediaOrigins],
    "frame-src": adOrigins.length ? adOrigins : ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  const policy = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (production && https) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

/** Origins must be plain https origins; anything else is ignored. */
export function parseOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .filter((o) => {
      try {
        const u = new URL(o);
        return u.protocol === "https:" && u.origin === o.replace(/\/$/, "");
      } catch {
        return false;
      }
    })
    .map((o) => o.replace(/\/$/, ""));
}

export function securityHeaders(options: CspOptions): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: buildCsp(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    // The legacy XSS auditor is removed from browsers and can introduce issues; disable it.
    { key: "X-XSS-Protection", value: "0" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value:
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=()",
    },
    ...(options.production && options.https
      ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
      : []),
  ];
}
