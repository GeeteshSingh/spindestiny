/** One stat inside a <dl>: label, value, and a decorative bar. */
export function StatBar({
  label,
  value,
  max = 100,
}: {
  label: string;
  value: number;
  max?: number;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-bold text-ink tabular-nums">{value}</dd>
      <dd aria-hidden className="mt-1.5 h-2 basis-full overflow-hidden rounded-full bg-night">
        <div
          className="h-full rounded-full bg-gradient-to-r from-villain-strong to-hero"
          style={{ width: `${pct}%` }}
        />
      </dd>
    </div>
  );
}
