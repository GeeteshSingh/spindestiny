"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { initAnalytics, trackPageView } from "@/lib/client/analytics";

/**
 * Counts page views for the owner's analytics (ADR-035). Rendered by the root layout only
 * when analytics is switched on in the server configuration. No cookies, no storage, no identifiers; one small beacon
 * per page view.
 */
export function AnalyticsBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    initAnalytics();
  }, []);
  useEffect(() => {
    if (pathname) trackPageView(pathname);
  }, [pathname]);
  return null;
}
