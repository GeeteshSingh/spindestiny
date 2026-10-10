import type { Metadata } from "next";
import { DismissReportButton, VisibilityButton } from "@/components/admin/admin-actions";
import { openReports } from "@/lib/admin/service";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Reports" };

const reasons = { OFFENSIVE: "Offensive", SPAM: "Spam", OTHER: "Other" } as const;

export default async function AdminReportsPage() {
  const reports = await openReports(getDb());
  return (
    <>
      <h1 className="font-display text-4xl font-bold text-ink">Open reports</h1>
      <p className="mt-2 max-w-[60ch] text-ink-muted">
        Hiding a character closes all of its open reports. Reports store no reporter details.
      </p>
      <ul className="mt-6 flex flex-col gap-3">
        {reports.length === 0 ? <li className="text-ink-muted">No open reports.</li> : null}
        {reports.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-surface p-4"
          >
            <div>
              <p className="font-bold text-ink">{r.character.name}</p>
              <p className="text-sm text-ink-muted">
                {reasons[r.reason]} · {formatDate(r.createdAt.toISOString())} · {r.character.id}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <VisibilityButton
                id={r.character.id}
                hidden={r.character.hiddenAt !== null}
                name={r.character.name}
              />
              <DismissReportButton id={r.id} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
