import { NextResponse, type NextRequest } from "next/server";
import { analyticsConfig } from "@/lib/analytics/config";
import { collect } from "@/lib/analytics/collector";
import { getDb } from "@/lib/db";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import type { RateLimitStore } from "@/lib/rate-limit/store";
import { UpstashRateLimitStore } from "@/lib/rate-limit/upstash-store";
import { loadServerConfig } from "@/lib/server/config";

export const dynamic = "force-dynamic";

let store: RateLimitStore | null = null;

/** Owner analytics beacon (ADR-035). Always 204, with no body, whatever happens. */
export async function POST(request: NextRequest) {
  const config = analyticsConfig();
  if (config.enabled) {
    try {
      const server = loadServerConfig();
      store ??= server.upstash
        ? new UpstashRateLimitStore(server.upstash.url, server.upstash.token)
        : new MemoryRateLimitStore();
      const site = process.env.NEXT_PUBLIC_SITE_URL;
      const siteHosts = [request.nextUrl.hostname.replace(/^www\./, "")];
      if (site) siteHosts.push(new URL(site).hostname.replace(/^www\./, ""));
      await collect(request, {
        db: getDb(),
        config,
        rateLimitStore: store,
        hmacSecret: server.hmacSecret,
        now: () => new Date(),
        siteHosts,
      });
    } catch {
      // Never surface analytics problems (collect already logs its own failures).
    }
  }
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
