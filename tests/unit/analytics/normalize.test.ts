// @vitest-environment node
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pageViewRows } from "@/lib/analytics/collector";
import { analyticsConfig } from "@/lib/analytics/config";
import {
  attribution,
  countryCode,
  deviceCategory,
  isBot,
  normalizePath,
  optedOut,
  parseAttributionHeader,
  referrerDomain,
  utmToken,
} from "@/lib/analytics/normalize";
import { parseRange } from "@/lib/analytics/report";

const SITE = ["spindestiny.example"];

describe("analytics configuration (ADR-035)", () => {
  it("is off unless ANALYTICS_ENABLED is exactly true", () => {
    expect(analyticsConfig({}).enabled).toBe(false);
    expect(analyticsConfig({ ANALYTICS_ENABLED: "1" }).enabled).toBe(false);
    expect(analyticsConfig({ ANALYTICS_ENABLED: "true" }).enabled).toBe(true);
  });

  it("trusts a country header only from the platform or explicit configuration", () => {
    expect(analyticsConfig({}).countryHeader).toBeNull();
    expect(analyticsConfig({ VERCEL: "1" }).countryHeader).toBe("x-vercel-ip-country");
    expect(analyticsConfig({ ANALYTICS_COUNTRY_HEADER: "CF-IPCountry" }).countryHeader).toBe(
      "cf-ipcountry"
    );
    expect(analyticsConfig({ ANALYTICS_COUNTRY_HEADER: "bad header!" }).countryHeader).toBeNull();
  });

  it("bounds retention", () => {
    expect(analyticsConfig({}).retentionDays).toBe(400);
    expect(analyticsConfig({ ANALYTICS_RETENTION_DAYS: "90" }).retentionDays).toBe(90);
    expect(analyticsConfig({ ANALYTICS_RETENTION_DAYS: "5" }).retentionDays).toBe(400);
    expect(analyticsConfig({ ANALYTICS_RETENTION_DAYS: "9999" }).retentionDays).toBe(400);
  });
});

describe("normalisation", () => {
  it("maps paths to known routes; never counts admin or API; character ids collapse", () => {
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("/spin?utm_source=x#top")).toBe("/spin");
    expect(normalizePath("/leaderboards/heroes/")).toBe("/leaderboards/heroes");
    expect(normalizePath("/characters/abc123def456")).toBe("/characters/:id");
    expect(normalizePath("/characters/NOT-AN-ID")).toBe("(other)");
    expect(normalizePath("/random/user/typed/path")).toBe("(other)");
    for (const p of [
      "/admin",
      "/admin/analytics",
      "/api/sessions",
      "spin",
      "",
      42,
      "/".repeat(400),
    ])
      expect(normalizePath(p), String(p)).toBeNull();
  });

  it("keeps only the referring domain, never its path or query", () => {
    expect(referrerDomain("https://www.Instagram.com/p/secret?id=me", SITE)).toBe("instagram.com");
    expect(referrerDomain("android-app://com.instagram.android/", SITE)).toBe(
      "com.instagram.android"
    );
    expect(referrerDomain("https://spindestiny.example/spin", SITE)).toBe("internal");
    expect(referrerDomain("http://localhost:3000/", SITE)).toBe("internal");
    for (const r of ["", "not a url", "javascript:alert(1)", "data:text/plain,x", null])
      expect(referrerDomain(r, SITE)).toBeNull();
  });

  it("accepts UTM values only as short tokens", () => {
    expect(utmToken(" Spring Launch ")).toBe("spring-launch");
    expect(utmToken("ig")).toBe("ig");
    for (const v of ["a".repeat(41), "<script>", "name@example.com", "", null])
      expect(utmToken(v)).toBeNull();
  });

  it("classifies devices and skips bots", () => {
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148";
    const ipad = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)";
    const androidTablet =
      "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/120 Safari/537.36";
    const desktop = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36";
    expect(deviceCategory(iphone, null)).toBe("mobile");
    expect(deviceCategory(ipad, null)).toBe("tablet");
    expect(deviceCategory(androidTablet, null)).toBe("tablet");
    expect(deviceCategory(desktop, null)).toBe("desktop");
    expect(deviceCategory(desktop, "?1")).toBe("mobile");
    expect(isBot("Googlebot/2.1")).toBe(true);
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot(desktop)).toBe(false);
  });

  it("respects Do Not Track and Global Privacy Control", () => {
    expect(optedOut(new Headers({ dnt: "1" }))).toBe(true);
    expect(optedOut(new Headers({ "sec-gpc": "1" }))).toBe(true);
    expect(optedOut(new Headers())).toBe(false);
  });

  it("reads the country only from the trusted header", () => {
    const h = new Headers({ "x-vercel-ip-country": "in", "cf-ipcountry": "US" });
    expect(countryCode(h, "x-vercel-ip-country")).toBe("IN");
    expect(countryCode(h, null)).toBeNull();
    expect(
      countryCode(new Headers({ "x-vercel-ip-country": "XX" }), "x-vercel-ip-country")
    ).toBeNull();
    expect(
      countryCode(new Headers({ "x-vercel-ip-country": "India" }), "x-vercel-ip-country")
    ).toBeNull();
  });

  it("attributes a visit: UTM source, else referrer, else direct", () => {
    expect(
      attribution({ referrer: "instagram.com", utmSource: "IG", utmCampaign: "launch" })
    ).toEqual({ source: "ig", medium: "referral", campaign: "launch" });
    expect(attribution({ referrer: "reddit.com" })).toEqual({
      source: "reddit.com",
      medium: "referral",
      campaign: null,
    });
    expect(attribution({ referrer: null })).toEqual({
      source: "(direct)",
      medium: "(none)",
      campaign: null,
    });
    expect(parseAttributionHeader("source=Instagram.com&medium=referral")).toEqual({
      source: "instagram.com",
      medium: "referral",
      campaign: null,
    });
    expect(parseAttributionHeader("source=(direct)&medium=(none)")).toEqual({
      source: "(direct)",
      medium: "(none)",
      campaign: null,
    });
    for (const bad of [null, "", "medium=x", "source=<b>", "source=" + "a".repeat(400)])
      expect(parseAttributionHeader(bad)).toBeNull();
  });

  it("an entry page view adds landing, referrer, source and UTM counters; an internal one doesn't", () => {
    const base = {
      path: "/spin",
      referrer: "reddit.com",
      utm: { source: "ig", medium: null, campaign: "launch" },
      country: "IN",
      device: "mobile",
    };
    const entry = pageViewRows({ ...base, entry: true });
    expect(entry.map((r) => `${r.dimension}:${r.key}:${r.views}/${r.entries}`)).toEqual([
      "total:all:1/1",
      "page:/spin:1/1",
      "country:IN:1/1",
      "device:mobile:1/1",
      "landing:/spin:1/1",
      "referrer:reddit.com:1/1",
      "source:ig:1/1",
      "utm_source:ig:1/1",
      "utm_campaign:launch:1/1",
    ]);
    const internal = pageViewRows({ ...base, entry: false, country: null });
    expect(internal.map((r) => `${r.dimension}:${r.key}:${r.views}/${r.entries}`)).toEqual([
      "total:all:1/0",
      "page:/spin:1/0",
      "country:unknown:1/0",
      "device:mobile:1/0",
    ]);
  });

  it("parses the date range", () => {
    expect(parseRange("7")).toBe(7);
    expect(parseRange("90")).toBe(90);
    expect(parseRange("365")).toBe(365);
    expect(parseRange("1000")).toBe(30);
    expect(parseRange(undefined)).toBe(30);
  });
});

describe("authorisation (static guarantees)", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? files(full) : [full];
    });

  it("only the admin analytics page reads the report, and it checks the admin first", () => {
    const readers = files(join(process.cwd(), "src/app")).filter((f) =>
      /@\/lib\/analytics\/report/.test(readFileSync(f, "utf8"))
    );
    expect(readers.map((f) => f.replace(process.cwd() + "/", ""))).toEqual([
      "src/app/admin/(console)/analytics/page.tsx",
    ]);
    const page = readFileSync(readers[0]!, "utf8");
    expect(page.indexOf("await requireAdmin()")).toBeGreaterThan(-1);
    expect(page.indexOf("await requireAdmin()")).toBeLessThan(page.indexOf("analyticsReport("));
    const middleware = readFileSync(join(process.cwd(), "src/middleware.ts"), "utf8");
    expect(middleware).toContain('"/admin/:path*"');
  });

  it("no client bundle reads analytics configuration or the database", () => {
    for (const f of files(join(process.cwd(), "src"))) {
      const text = readFileSync(f, "utf8");
      if (!text.startsWith('"use client"')) continue;
      expect(text, f).not.toMatch(/analytics\/(config|report|collector)|@\/lib\/db|ANALYTICS_/);
    }
  });
});
