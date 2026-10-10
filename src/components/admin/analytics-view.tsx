import Link from "next/link";
import type { ReactNode } from "react";
import type { AnalyticsReport, Row } from "@/lib/analytics/report";
import { RANGES } from "@/lib/analytics/report";

/**
 * Owner analytics page (ADR-035). Presentational: the page loads the report after
 * `requireAdmin()`. Server-rendered HTML only (no client script, no chart library).
 */

const fmt = (n: number) => n.toLocaleString("en-IN");
const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";

let countryNames: Intl.DisplayNames | null = null;
function countryName(code: string) {
  if (code === "unknown") return "Unknown";
  try {
    countryNames ??= new Intl.DisplayNames(["en"], { type: "region" });
    return countryNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const LABELS: Record<string, string> = {
  "(direct)": "Direct or unknown",
  "(other)": "Other (daily limit of distinct values reached)",
  "(not recorded)": "Not recorded (analytics was off)",
};
const label = (key: string) => LABELS[key] ?? key;

function Card({ title, value, hint }: { title: string; value: string; hint?: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-5">
      <dt className="text-sm text-ink-muted">{title}</dt>
      <dd className="mt-1 font-display text-3xl font-bold text-ink tabular-nums">{value}</dd>
      {hint ? <dd className="mt-1 text-xs text-ink-muted">{hint}</dd> : null}
    </div>
  );
}

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="font-display text-2xl font-bold text-ink">
        {title}
      </h2>
      {intro ? <p className="mt-1 max-w-3xl text-sm text-ink-muted">{intro}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Table({
  caption,
  rows,
  keyLabel,
  render = label,
  measure,
  testId,
}: {
  caption: string;
  rows: Row[];
  keyLabel: string;
  render?: (key: string) => string;
  measure: "entries" | "views";
  testId?: string;
}) {
  if (rows.length === 0) return <p className="text-ink-muted">No data for this period.</p>;
  const total = rows.reduce((n, r) => n + r[measure], 0);
  return (
    <table className="w-full max-w-2xl text-left text-sm" data-testid={testId}>
      <caption className="sr-only">{caption}</caption>
      <thead className="text-ink-muted">
        <tr>
          <th scope="col" className="py-2 pr-4">
            {keyLabel}
          </th>
          <th scope="col" className="py-2 pr-4 text-right">
            {measure === "entries" ? "Visits" : "Page views"}
          </th>
          <th scope="col" className="py-2 text-right">
            Share
          </th>
        </tr>
      </thead>
      <tbody className="text-ink">
        {rows.map((r) => (
          <tr key={r.key} className="border-t border-line">
            <td className="py-2 pr-4 break-all">{render(r.key)}</td>
            <td className="py-2 pr-4 text-right tabular-nums">{fmt(r[measure])}</td>
            <td className="py-2 text-right tabular-nums">{pct(r[measure], total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function AnalyticsView({ report }: { report: AnalyticsReport }) {
  const t = report.totals;
  const max = Math.max(1, ...report.series.map((p) => p.views));
  return (
    <>
      <h1 className="font-display text-4xl font-bold text-ink">Analytics</h1>
      <p className="mt-2 max-w-3xl text-ink-muted">
        {report.from} to {report.to} (UTC). Cookieless and aggregate: no visitor is identified, so
        “visits” are estimates and there is no unique-visitor count.
      </p>
      <nav aria-label="Period" className="mt-4 flex flex-wrap gap-2">
        {RANGES.map((d) => (
          <Link
            key={d}
            href={`/admin/analytics?days=${d}`}
            aria-current={d === report.days ? "page" : undefined}
            className={
              d === report.days
                ? "rounded-control bg-hero px-3 py-2 font-bold text-night-deep"
                : "rounded-control border border-line-strong px-3 py-2 font-bold text-ink hover:bg-surface"
            }
          >
            Last {d} days
          </Link>
        ))}
      </nav>
      {report.notes.length > 0 ? (
        <ul
          className="mt-4 flex flex-col gap-1 text-sm text-ink-muted"
          data-testid="analytics-notes"
        >
          {report.notes.map((n) => (
            <li key={n}>• {n}</li>
          ))}
        </ul>
      ) : null}

      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="analytics-totals">
        <Card title="Page views" value={fmt(t.views)} />
        <Card
          title="Visits (estimate)"
          value={fmt(t.visits)}
          hint="Arrivals from outside the site or direct"
        />
        <Card
          title="Spins started"
          value={fmt(t.spinStarts)}
          hint="New game sessions (server records)"
        />
        <Card
          title="Characters completed"
          value={fmt(t.completions)}
          hint={`${pct(t.completions, t.spinStarts)} of spins started`}
        />
        <Card
          title="Shares"
          value={fmt(t.shares)}
          hint="Share sheet or link copied (browser-reported)"
        />
        <Card title="Character page views" value={fmt(t.characterPageViews)} />
        <Card
          title="Character pages opened from outside"
          value={fmt(t.characterPageVisits)}
          hint="Mostly shared links"
        />
      </dl>

      <Section
        id="funnel"
        title="Funnel"
        intro="Each step is counted on its own (no visitor is followed), so the steps are comparable but not a strict per-person funnel."
      >
        <ol className="flex flex-col gap-2 text-ink" data-testid="funnel">
          {[
            ["Visits", t.visits],
            ["Spins started", t.spinStarts],
            ["Characters completed", t.completions],
            ["Shares", t.shares],
            ["Character pages opened from outside", t.characterPageVisits],
          ].map(([name, value], i, all) => (
            <li key={name as string} className="flex flex-wrap items-baseline gap-3">
              <span className="w-72 font-bold">{name}</span>
              <span className="tabular-nums">{fmt(value as number)}</span>
              {i > 0 ? (
                <span className="text-sm text-ink-muted">
                  ({pct(value as number, all[i - 1]![1] as number)} of previous step)
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </Section>

      <Section id="trend" title="Daily trend">
        <table className="w-full text-left text-sm" data-testid="trend">
          <caption className="sr-only">
            Daily page views, visits, spins, completions and shares
          </caption>
          <thead className="text-ink-muted">
            <tr>
              <th scope="col" className="py-1 pr-4">
                Day
              </th>
              <th scope="col" className="py-1 pr-4">
                Page views
              </th>
              <th scope="col" className="py-1 pr-4 text-right">
                Visits
              </th>
              <th scope="col" className="py-1 pr-4 text-right">
                Spins
              </th>
              <th scope="col" className="py-1 pr-4 text-right">
                Completed
              </th>
              <th scope="col" className="py-1 text-right">
                Shares
              </th>
            </tr>
          </thead>
          <tbody className="text-ink">
            {[...report.series].reverse().map((p) => (
              <tr key={p.day} className="border-t border-line">
                <td className="py-1 pr-4 tabular-nums">{p.day}</td>
                <td className="py-1 pr-4">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="inline-block h-2 rounded bg-hero"
                      style={{ width: `${Math.max(2, (p.views / max) * 160)}px` }}
                    />
                    <span className="tabular-nums">{fmt(p.views)}</span>
                  </span>
                </td>
                <td className="py-1 pr-4 text-right tabular-nums">{fmt(p.visits)}</td>
                <td className="py-1 pr-4 text-right tabular-nums">{fmt(p.spinStarts)}</td>
                <td className="py-1 pr-4 text-right tabular-nums">{fmt(p.completions)}</td>
                <td className="py-1 text-right tabular-nums">{fmt(p.shares)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section
        id="channels"
        title="Channels"
        intro="Where visits came from (UTM source if the link was tagged, else the referring site), and how many game sessions each channel started and finished."
      >
        {report.channels.length === 0 ? (
          <p className="text-ink-muted">No data for this period.</p>
        ) : (
          <table className="w-full max-w-3xl text-left text-sm" data-testid="channels">
            <caption className="sr-only">Visits, spins and completions by channel</caption>
            <thead className="text-ink-muted">
              <tr>
                <th scope="col" className="py-2 pr-4">
                  Channel
                </th>
                <th scope="col" className="py-2 pr-4 text-right">
                  Visits
                </th>
                <th scope="col" className="py-2 pr-4 text-right">
                  Spins started
                </th>
                <th scope="col" className="py-2 pr-4 text-right">
                  Completed
                </th>
                <th scope="col" className="py-2 text-right">
                  Spins per visit
                </th>
              </tr>
            </thead>
            <tbody className="text-ink">
              {report.channels.map((c) => (
                <tr key={c.source} className="border-t border-line">
                  <td className="py-2 pr-4 break-all">{label(c.source)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{fmt(c.visits)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{fmt(c.spinStarts)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{fmt(c.completions)}</td>
                  <td className="py-2 text-right tabular-nums">{pct(c.spinStarts, c.visits)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <div className="grid gap-x-10 lg:grid-cols-2">
        <Section
          id="countries"
          title="Countries"
          intro={report.countryAvailable ? undefined : "Not available on this host."}
        >
          <Table
            caption="Visits by country"
            rows={report.countries}
            keyLabel="Country"
            render={countryName}
            measure="entries"
            testId="countries"
          />
        </Section>
        <Section id="referrers" title="Referring sites">
          <Table
            caption="Visits by referring site"
            rows={report.referrers}
            keyLabel="Site"
            measure="entries"
            testId="referrers"
          />
        </Section>
        <Section id="landings" title="Landing pages">
          <Table
            caption="Visits by landing page"
            rows={report.landings}
            keyLabel="Page"
            measure="entries"
          />
        </Section>
        <Section id="pages" title="Top pages">
          <Table caption="Page views by page" rows={report.pages} keyLabel="Page" measure="views" />
        </Section>
        <Section id="devices" title="Devices">
          <Table
            caption="Visits by device type"
            rows={report.devices}
            keyLabel="Device"
            measure="entries"
          />
        </Section>
        <Section
          id="campaigns"
          title="Campaigns (UTM)"
          intro="Only links you tag with utm_source, utm_medium or utm_campaign."
        >
          <Table
            caption="Visits by UTM source"
            rows={report.utmSources}
            keyLabel="utm_source"
            measure="entries"
          />
          <div className="mt-4">
            <Table
              caption="Visits by UTM medium"
              rows={report.utmMediums}
              keyLabel="utm_medium"
              measure="entries"
            />
          </div>
          <div className="mt-4">
            <Table
              caption="Visits by UTM campaign"
              rows={report.utmCampaigns}
              keyLabel="utm_campaign"
              measure="entries"
            />
          </div>
        </Section>
      </div>
    </>
  );
}
