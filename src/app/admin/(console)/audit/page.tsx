import type { Metadata } from "next";
import { auditLog } from "@/lib/admin/service";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Audit log" };

const time = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});

export default async function AdminAuditPage() {
  const events = await auditLog(getDb());
  return (
    <>
      <h1 className="font-display text-4xl font-bold text-ink">Audit log</h1>
      <p className="mt-2 text-ink-muted">
        Most recent 100 events, UTC. The log can&apos;t be edited.
      </p>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-ink-muted">
            <tr>
              <th scope="col" className="py-2 pr-4">
                Time
              </th>
              <th scope="col" className="py-2 pr-4">
                Action
              </th>
              <th scope="col" className="py-2 pr-4">
                Target
              </th>
              <th scope="col" className="py-2">
                Admin
              </th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className="border-t border-line text-ink">
                <td className="py-2 pr-4 whitespace-nowrap tabular-nums">
                  {time.format(e.createdAt)}
                </td>
                <td className="py-2 pr-4 font-bold">{e.action}</td>
                <td className="py-2 pr-4">{e.targetId ? `${e.targetType} ${e.targetId}` : "—"}</td>
                <td className="py-2 font-mono text-xs">{e.adminId?.slice(0, 8) ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
