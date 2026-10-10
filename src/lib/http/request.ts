import type { NextRequest } from "next/server";

/**
 * CSRF defence for cookie-authenticated POSTs, on top of SameSite=Lax cookies.
 * Browsers send Origin on cross-origin and same-origin POSTs; clients that don't send
 * it (curl, server-to-server) cannot ride a visitor's cookie, so they are allowed.
 */
export function isCrossSiteRequest(request: NextRequest): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = request.headers.get("origin");
  return origin !== null && origin !== request.nextUrl.origin;
}

/**
 * Client address for rate limiting only. On Vercel, x-real-ip / x-forwarded-for are set by
 * the platform. Elsewhere they can be spoofed by clients, which only lets an abuser spread
 * across buckets (documented limitation, ADR-018). Never logged or stored raw.
 */
export function clientIp(request: NextRequest): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}
