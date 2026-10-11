// @vitest-environment node
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { loadServerConfig } from "@/lib/server/config";
import { ConfigError, diagnosticCode } from "@/lib/server/diagnose";
import { LATEST_MIGRATION } from "@/lib/server/readiness";

const known = (code: string) =>
  new Prisma.PrismaClientKnownRequestError("x", { code, clientVersion: "7" });
const SECRET = "s".repeat(40);

describe("failure diagnosis (no values, codes only)", () => {
  it("classifies configuration problems", () => {
    const code = (env: Record<string, string>) => {
      try {
        loadServerConfig(env);
        return "ok";
      } catch (e) {
        return diagnosticCode(e);
      }
    };
    expect(code({ NODE_ENV: "production" })).toBe("config_hmac_secret_invalid");
    expect(code({ NODE_ENV: "production", APP_HMAC_SECRET: "too-short-value" })).toBe(
      "config_hmac_secret_invalid"
    );
    expect(
      code({
        NODE_ENV: "production",
        APP_HMAC_SECRET: SECRET,
        UPSTASH_REDIS_REST_URL: "https://x.example",
      })
    ).toBe("config_upstash_incomplete");
    expect(
      code({ NODE_ENV: "production", APP_HMAC_SECRET: SECRET, RATE_LIMIT_REVEALS_PER_MINUTE: "-4" })
    ).toBe("config_invalid");
    expect(code({ NODE_ENV: "production", APP_HMAC_SECRET: SECRET })).toBe("ok");
  });

  it("never echoes a configured value in the error message", () => {
    const secret = "my-very-secret-but-too-short";
    try {
      loadServerConfig({
        NODE_ENV: "production",
        APP_HMAC_SECRET: secret,
        UPSTASH_REDIS_REST_URL: "not a url secret-token-xyz",
        UPSTASH_REDIS_REST_TOKEN: "t",
      });
    } catch (e) {
      expect(String((e as Error).message)).not.toMatch(/my-very-secret|secret-token-xyz/);
    }
  });

  it("classifies database errors by Prisma code", () => {
    expect(diagnosticCode(known("P2021"))).toBe("db_schema_missing");
    expect(diagnosticCode(known("P2022"))).toBe("db_schema_missing");
    expect(diagnosticCode(known("P1001"))).toBe("db_unreachable");
    expect(diagnosticCode(known("P1000"))).toBe("db_auth_failed");
    expect(diagnosticCode(known("P2002"))).toBe("db_error");
    expect(
      diagnosticCode(new ConfigError("config_database_url_missing", "DATABASE_URL is not set."))
    ).toBe("config_database_url_missing");
    expect(diagnosticCode(new Error("connect ECONNREFUSED 10.0.0.1:5432"))).toBe("db_unreachable");
    expect(diagnosticCode(new Error("something else"))).toBe("unknown");
  });

  it("LATEST_MIGRATION is the newest migration in the repository", () => {
    const dirs = readdirSync(join(process.cwd(), "prisma/migrations"), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    expect(LATEST_MIGRATION).toBe(dirs.at(-1));
  });
});

describe("configuration diagnostics", () => {
  it("names every invalid variable, never its value", () => {
    const secretValue = "short-secret-value";
    let message = "";
    try {
      loadServerConfig({
        NODE_ENV: "production",
        APP_HMAC_SECRET: secretValue,
        RATE_LIMIT_REVEALS_PER_MINUTE: "-9",
        UPSTASH_REDIS_REST_URL: "not-a-url",
      });
    } catch (e) {
      message = (e as Error).message;
      expect(diagnosticCode(e)).toBe("config_hmac_secret_invalid");
    }
    expect(message).toContain("APP_HMAC_SECRET");
    expect(message).toContain("RATE_LIMIT_REVEALS_PER_MINUTE");
    expect(message).toContain("UPSTASH_REDIS_REST_URL");
    expect(message).not.toMatch(/short-secret-value|not-a-url|-9/);
  });
});

describe("failure logging", () => {
  it("adds a stable reason code and redacts values", async () => {
    const { logFailure } = await import("@/lib/server/log");
    const { vi } = await import("vitest");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logFailure(
      "api_error",
      { route: "GET /x" },
      new Error("connect ECONNREFUSED postgresql://user:hunter2-password@db.example.com/x")
    );
    logFailure(
      "api_config_error",
      { route: "GET /y" },
      new ConfigError("config_database_url_missing", "DATABASE_URL is not set.")
    );
    const [[e1, p1], [e2, p2]] = spy.mock.calls as [string, Record<string, string>][];
    expect([e1, p1.reason, p1.route]).toEqual(["api_error", "db_unreachable", "GET /x"]);
    expect([e2, p2.reason]).toEqual(["api_config_error", "config_database_url_missing"]);
    expect(JSON.stringify(spy.mock.calls)).not.toContain("hunter2-password");
    spy.mockRestore();
  });
});
