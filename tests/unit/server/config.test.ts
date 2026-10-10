// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadServerConfig } from "@/lib/server/config";

const SECRET = "x".repeat(32);

describe("loadServerConfig", () => {
  it("uses the approved initial rate limits by default (ADR-018)", () => {
    const config = loadServerConfig({ NODE_ENV: "development" });
    expect(config.rateLimits).toEqual({
      newSessionsPerHour: 10,
      newSessionsPerMinute: 3,
      revealsPerMinute: 60,
    });
  });

  it("reads overridden limits from the environment", () => {
    const config = loadServerConfig({
      NODE_ENV: "development",
      RATE_LIMIT_NEW_SESSIONS_PER_HOUR: "20",
      RATE_LIMIT_NEW_SESSIONS_PER_MINUTE: "5",
      RATE_LIMIT_REVEALS_PER_MINUTE: "120",
    });
    expect(config.rateLimits).toEqual({
      newSessionsPerHour: 20,
      newSessionsPerMinute: 5,
      revealsPerMinute: 120,
    });
  });

  it.each(["0", "-1", "1.5", "ten"])("rejects an invalid limit %j", (value) => {
    expect(() =>
      loadServerConfig({ NODE_ENV: "development", RATE_LIMIT_REVEALS_PER_MINUTE: value })
    ).toThrow();
  });

  it("requires APP_HMAC_SECRET in production", () => {
    expect(() => loadServerConfig({ NODE_ENV: "production" })).toThrow(/APP_HMAC_SECRET/);
    expect(() => loadServerConfig({ NODE_ENV: "production", APP_HMAC_SECRET: "short" })).toThrow();
  });

  it("uses a clearly marked development secret outside production", () => {
    const config = loadServerConfig({ NODE_ENV: "development" });
    expect(config.hmacSecret).toMatch(/insecure-development-only/);
    expect(config.usingDevelopmentSecret).toBe(true);
  });

  it("treats empty strings as unset", () => {
    const config = loadServerConfig({
      NODE_ENV: "development",
      APP_HMAC_SECRET: "",
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
    });
    expect(config.upstash).toBeNull();
    expect(config.usingDevelopmentSecret).toBe(true);
  });

  it("requires both Upstash variables or neither", () => {
    expect(() =>
      loadServerConfig({
        NODE_ENV: "production",
        APP_HMAC_SECRET: SECRET,
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
      })
    ).toThrow(/UPSTASH/);
  });

  it("enables secure cookies only in production", () => {
    expect(loadServerConfig({ NODE_ENV: "development" }).secureCookies).toBe(false);
    expect(
      loadServerConfig({ NODE_ENV: "production", APP_HMAC_SECRET: SECRET }).secureCookies
    ).toBe(true);
  });
});
