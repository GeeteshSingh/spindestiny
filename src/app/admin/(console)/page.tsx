import type { Metadata } from "next";
import { dashboard } from "@/lib/admin/service";
import { getDb } from "@/lib/db";
import { renderSummary } from "@/lib/reels/service";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const [stats, reels] = await Promise.all([dashboard(getDb()), renderSummary(getDb())]);
  const reelItems = [
    ["Queued", (reels.QUEUED ?? 0) + (reels.RENDERING ?? 0)],
    ["Rendered", reels.SUCCEEDED ?? 0],
    ["Failed", reels.FAILED ?? 0],
  ] as const;
  const blockers = loadBusiness().launchBlockers;
  const items = [
    ["Completed characters", stats.completed],
    ["Hidden by moderators", stats.hidden],
    ["Open sessions", stats.openSessions],
    ["Open reports", stats.openReports],
  ] as const;
  return (
    <>
      <h1 className="font-display text-4xl font-bold text-ink">Overview</h1>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([label, value]) => (
          <div key={label} className="rounded-card border border-line bg-surface p-5">
            <dt className="text-sm text-ink-muted">{label}</dt>
            <dd className="mt-1 font-display text-3xl font-bold text-ink tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-10 font-display text-2xl font-bold text-ink">Reels</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-3" data-testid="reel-summary">
        {reelItems.map(([label, value]) => (
          <div key={label} className="rounded-card border border-line bg-surface p-5">
            <dt className="text-sm text-ink-muted">{label}</dt>
            <dd className="mt-1 font-display text-3xl font-bold text-ink tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-sm text-ink-muted">
        Videos are made by the separate render worker. Queued jobs wait until it runs.
      </p>
      <h2 className="mt-10 font-display text-2xl font-bold text-ink">Launch readiness</h2>
      {blockers.length === 0 ? (
        <p className="mt-2 text-ink-muted">All operator details are configured.</p>
      ) : (
        <>
          <p className="mt-2 text-ink-muted">
            These operator details are missing or invalid. Policy pages show them as &ldquo;not yet
            published&rdquo; until they are set:
          </p>
          <ul className="mt-3 list-disc pl-6 text-ink" data-testid="launch-blockers">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
