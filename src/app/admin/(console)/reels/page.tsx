import type { Metadata } from "next";
import { ReelDashboardView } from "@/components/admin/reel-dashboard";
import { reelDashboard } from "@/lib/admin/reels-dashboard";
import { requireAdmin } from "@/lib/admin/server";
import { getDb } from "@/lib/db";
import { loadInstagramConfig } from "@/lib/instagram/client";

export const metadata: Metadata = { title: "Reels" };
export const dynamic = "force-dynamic";

export default async function AdminReelsPage() {
  await requireAdmin();
  const data = await reelDashboard(getDb(), loadInstagramConfig(), new Date());
  return <ReelDashboardView data={data} />;
}
