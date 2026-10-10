import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { RenderDetailView } from "@/components/admin/reel-dashboard";
import { renderDetail } from "@/lib/admin/reels-dashboard";
import { requireAdmin } from "@/lib/admin/server";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Reel" };
export const dynamic = "force-dynamic";

export default async function AdminReelPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const detail = await renderDetail(getDb(), id);
  if (!detail) notFound();
  return <RenderDetailView detail={detail} />;
}
