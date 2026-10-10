import Link from "next/link";
import { CharacterCrest } from "@/components/character/character-crest";
import { AlignmentBadge, RarityBadge, type RarityTier } from "@/components/ui/badge";
import { capitalize, formatDate } from "@/lib/format";
import type { LeaderboardEntry } from "@/lib/leaderboard/query";

/** One page of a leaderboard, in the order and with the ranks the server returned. */
export function LeaderboardList({ entries }: { entries: LeaderboardEntry[] }) {
  return (
    <ol className="flex flex-col gap-2" data-testid="leaderboard-entries">
      {entries.map((entry) => (
        <li
          key={entry.id}
          data-character-id={entry.id}
          className="grid grid-cols-[2.75rem_3rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-card border border-line bg-surface p-3 sm:grid-cols-[3.5rem_3.5rem_minmax(0,1fr)_auto] sm:gap-x-4 sm:p-4"
        >
          <p className="text-center font-display text-2xl font-bold text-ink tabular-nums">
            <span className="sr-only">Rank </span>
            {entry.rank}
          </p>
          <CharacterCrest
            alignment={entry.alignment}
            className="size-12 overflow-hidden rounded-control sm:size-14"
          />
          <div className="min-w-0">
            <Link
              href={`/characters/${entry.id}`}
              className="font-bold text-ink [overflow-wrap:anywhere] underline-offset-4 hover:underline"
            >
              {entry.name}
            </Link>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <AlignmentBadge alignment={entry.alignment} />
              <RarityBadge tier={entry.rarity as RarityTier}>
                {capitalize(entry.rarity)}
              </RarityBadge>
            </div>
          </div>
          <div className="col-span-3 flex items-baseline justify-between gap-4 border-t border-line pt-2 sm:col-span-1 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
            <p className="text-ink-muted">
              Score <span className="text-xl font-bold text-ink tabular-nums">{entry.score}</span>
            </p>
            <p className="text-sm text-ink-faint">
              Created <time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
