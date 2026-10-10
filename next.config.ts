import type { NextConfig } from "next";
import { parseOrigins, securityHeaders } from "./src/lib/server/csp";

const production = process.env.NODE_ENV === "production";
const adsEnabled = process.env.NEXT_PUBLIC_ADS_ENABLED === "true";
// HSTS and upgrade-insecure-requests only for a real HTTPS deployment, never localhost.
const https = /^https:\/\//.test(process.env.NEXT_PUBLIC_SITE_URL ?? "");

const nextConfig: NextConfig = {
  // Don't advertise the framework in an X-Powered-By header.
  poweredByHeader: false,
  // Prevent false workspace-root detection when a parent dir has a lockfile
  outputFileTracingRoot: process.cwd(),
  // Security headers and CSP for all routes (ADR-029)
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders({
          production,
          https,
          adOrigins: adsEnabled ? parseOrigins(process.env.ADS_ALLOWED_ORIGINS) : [],
          mediaOrigins: parseOrigins(process.env.MEDIA_ALLOWED_ORIGINS),
        }),
      },
    ];
  },
  // Image domains for character artwork (expand as needed)
  images: {
    remotePatterns: [],
  },
  // Log only errors in production
  logging: {
    fetches: {
      fullUrl: process.env.NODE_ENV === "development",
    },
  },
};

export default nextConfig;
