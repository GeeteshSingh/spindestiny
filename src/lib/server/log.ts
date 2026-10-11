import { diagnosticCode } from "./diagnose";

/**
 * Server error logging without personal data (Phase 8). Only an event name, a few fixed
 * context fields and a redacted, truncated error message are logged: emails, IP addresses
 * and long token-like strings are replaced before anything reaches the logs.
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const IPV6 = /\b(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{1,4}\b/gi;
const TOKEN = /[A-Za-z0-9_\-+/=]{32,}/g;
const URL_CREDENTIALS = /(\w+:\/\/)[^\s/@]+@/g;

export function redact(text: string): string {
  return text
    .replace(URL_CREDENTIALS, "$1[credentials]@")
    .replace(EMAIL, "[email]")
    .replace(IPV6, "[ip]")
    .replace(IPV4, "[ip]")
    .replace(TOKEN, "[token]")
    .slice(0, 300);
}

/**
 * Like logError, plus a stable reason code (e.g. config_database_url_missing,
 * db_schema_missing) so failures are diagnosable from logs without any values.
 */
export function logFailure(event: string, context: Record<string, string>, error: unknown) {
  logError(event, { ...context, reason: diagnosticCode(error) }, error);
}

export function logError(event: string, context: Record<string, string> = {}, error?: unknown) {
  const message =
    error instanceof Error ? error.message : error === undefined ? undefined : String(error);
  console.error(event, {
    ...context,
    ...(message !== undefined ? { message: redact(message) } : {}),
  });
}

/** `context` takes fixed, non-personal fields only (ids, counts, flags). */
export function logWarning(event: string, context?: Record<string, string | number | boolean>) {
  if (context) console.warn(event, context);
  else console.warn(event);
}
