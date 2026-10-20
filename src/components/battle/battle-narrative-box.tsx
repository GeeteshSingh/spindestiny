import { ScrollText, Sparkles } from "lucide-react";

export function BattleNarrativeBox({
  narrative,
  rulesVersion,
  roundCount,
  eventCount,
}: {
  narrative: string | null;
  rulesVersion: string;
  roundCount: number;
  eventCount: number;
}) {
  return (
    <div className="rounded-card border border-line-strong bg-surface p-6 my-6 shadow-md">
      <div className="flex items-center gap-2 border-b border-line pb-3 mb-4">
        {narrative ? (
          <>
            <Sparkles className="size-5 text-accent" />
            <h3 className="font-display text-xl text-ink">Chronicle Lore</h3>
          </>
        ) : (
          <>
            <ScrollText className="size-5 text-ink-muted" />
            <h3 className="font-display text-xl text-ink">Authoritative Duel Record</h3>
          </>
        )}
      </div>

      {narrative ? (
        <div className="prose prose-invert max-w-none text-ink leading-relaxed font-serif text-base first-letter:float-left first-letter:text-4xl first-letter:pr-2 first-letter:font-bold first-letter:text-accent">
          {narrative}
        </div>
      ) : (
        <div className="space-y-2 text-sm text-ink-muted">
          <p>
            This duel was simulated under authoritative combat engine{" "}
            <span className="font-mono text-xs text-accent bg-surface-raised px-1.5 py-0.5 rounded-control">
              {rulesVersion}
            </span>
            .
          </p>
          <p className="text-xs text-ink-faint">
            Total Rounds: <span className="text-ink font-semibold">{roundCount}</span> | Total Actions Logged:{" "}
            <span className="text-ink font-semibold">{eventCount}</span> | State: Immutable & Fully Deterministic
          </p>
        </div>
      )}
    </div>
  );
}
