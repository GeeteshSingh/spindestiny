import type { Metadata } from "next";
import { AnalyticsView } from "@/components/admin/analytics-view";
import { requireAdmin } from "@/lib/admin/server";
import { analyticsConfig } from "@/lib/analytics/config";
import { analyticsReport, parseRange } from "@/lib/analytics/report";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

/** Owner analytics (ADR-035). Server-rendered after an admin check; no API exposes this data. */
export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const days = parseRange((await searchParams).days);
  const report = await analyticsReport(getDb(), analyticsConfig(), { days, now: new Date() });
  return <AnalyticsView report={report} />;
}
