import { z } from "zod";

/** Placeholder secret for local development only. Production refuses to start without a real one. */
const DEVELOPMENT_SECRET = "insecure-development-only-secret-change-me-0000000000";

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);
const positiveInt = (fallback: number) =>
  z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(fallback));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_HMAC_SECRET: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  RATE_LIMIT_NEW_SESSIONS_PER_HOUR: positiveInt(10),
  RATE_LIMIT_NEW_SESSIONS_PER_MINUTE: positiveInt(3),
  RATE_LIMIT_REVEALS_PER_MINUTE: positiveInt(60),
  UPSTASH_REDIS_REST_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  UPSTASH_REDIS_REST_TOKEN: z.preprocess(emptyToUndefined, z.string().optional()),
});

export type ServerConfig = {
  production: boolean;
  /** Secret for HMAC-derived session tokens and hashed IPs. */
  hmacSecret: string;
  usingDevelopmentSecret: boolean;
  secureCookies: boolean;
  /** Initial values approved in ADR-018; configurable via environment. */
  rateLimits: {
    newSessionsPerHour: number;
    newSessionsPerMinute: number;
    revealsPerMinute: number;
  };
  upstash: { url: string; token: string } | null;
};

/** Parses and validates server configuration. Throws with a clear message when misconfigured. */
export function loadServerConfig(
  env: Record<string, string | undefined> = process.env
): ServerConfig {
  const parsed = envSchema.parse(env);
  const production = parsed.NODE_ENV === "production";

  if (production && !parsed.APP_HMAC_SECRET) {
    throw new Error("APP_HMAC_SECRET must be set (at least 32 characters) in production.");
  }
  if (Boolean(parsed.UPSTASH_REDIS_REST_URL) !== Boolean(parsed.UPSTASH_REDIS_REST_TOKEN)) {
    throw new Error("Set both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN, or neither.");
  }

  return {
    production,
    hmacSecret: parsed.APP_HMAC_SECRET ?? DEVELOPMENT_SECRET,
    usingDevelopmentSecret: !parsed.APP_HMAC_SECRET,
    secureCookies: production,
    rateLimits: {
      newSessionsPerHour: parsed.RATE_LIMIT_NEW_SESSIONS_PER_HOUR,
      newSessionsPerMinute: parsed.RATE_LIMIT_NEW_SESSIONS_PER_MINUTE,
      revealsPerMinute: parsed.RATE_LIMIT_REVEALS_PER_MINUTE,
    },
    upstash:
      parsed.UPSTASH_REDIS_REST_URL && parsed.UPSTASH_REDIS_REST_TOKEN
        ? { url: parsed.UPSTASH_REDIS_REST_URL, token: parsed.UPSTASH_REDIS_REST_TOKEN }
        : null,
  };
}
