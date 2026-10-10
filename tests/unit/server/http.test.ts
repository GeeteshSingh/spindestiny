// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { clientIp, isCrossSiteRequest } from "@/lib/http/request";

const req = (headers: Record<string, string>, url = "https://spindestiny.example/api/sessions") =>
  new NextRequest(url, { method: "POST", headers });

describe("isCrossSiteRequest", () => {
  it("allows same-origin requests", () => {
    expect(isCrossSiteRequest(req({ origin: "https://spindestiny.example" }))).toBe(false);
    expect(isCrossSiteRequest(req({ "sec-fetch-site": "same-origin" }))).toBe(false);
  });

  it("allows requests without Origin (non-browser clients cannot ride a cookie)", () => {
    expect(isCrossSiteRequest(req({}))).toBe(false);
  });

  it("rejects a different Origin", () => {
    expect(isCrossSiteRequest(req({ origin: "https://evil.example" }))).toBe(true);
    expect(isCrossSiteRequest(req({ origin: "http://spindestiny.example" }))).toBe(true);
  });

  it("rejects Sec-Fetch-Site: cross-site even without Origin", () => {
    expect(isCrossSiteRequest(req({ "sec-fetch-site": "cross-site" }))).toBe(true);
  });
});

describe("clientIp", () => {
  it("prefers x-real-ip, then the first x-forwarded-for entry", () => {
    expect(clientIp(req({ "x-real-ip": "198.51.100.1", "x-forwarded-for": "203.0.113.9" }))).toBe(
      "198.51.100.1"
    );
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe("203.0.113.9");
  });

  it("falls back to a fixed bucket when no address is available", () => {
    expect(clientIp(req({}))).toBe("unknown");
  });
});
