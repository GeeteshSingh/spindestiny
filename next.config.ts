import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prevent false workspace-root detection when a parent dir has a lockfile
  outputFileTracingRoot: process.cwd(),
  // Security headers for all routes
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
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
