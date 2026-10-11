import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * A usable shared secret: at least 32 characters with no surrounding whitespace.
 * (Request headers are trimmed by the Fetch API, so a padded secret could never match.)
 * The configured value is never altered; an unusable one simply counts as not configured.
 */
export function secretConfigured(secret: string | undefined): secret is string {
  return typeof secret === "string" && secret.length >= 32 && secret === secret.trim();
}

/**
 * True when `header` is exactly `Bearer <secret>`. Refuses everything when the secret isn't
 * usable (see secretConfigured). Constant-time comparison of fixed-length digests.
 * Used by the cron endpoints and the detailed readiness check.
 */
export function authorised(header: string | null, secret: string | undefined): boolean {
  if (!secretConfigured(secret) || !header) return false;
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}
