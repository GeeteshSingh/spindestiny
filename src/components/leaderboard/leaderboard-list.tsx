import Link from "next/link";
import { CharacterCrest } from "@/components/character/character-crest";
import { AlignmentBadge, RarityBadge, type RarityTier } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { capitalize, formatDate } from "@/lib/format";
import type { LeaderboardEntry } from "@/lib/leaderboard/query";

/** One page of a leaderboard, set as a ledger, in the order and with the ranks the server returned. */
export function LeaderboardList({ entries }: { entries: LeaderboardEntry[] }) {
  return (
    <ol className="border-t border-line-strong" data-testid="leaderboard-entries">
      {entries.map((entry) => (
        <li
          key={entry.id}
          data-character-id={entry.id}
          className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-4 sm:grid-cols-[4rem_3.5rem_minmax(0,1fr)_auto] sm:gap-x-5"
        >
          <p
            className={cn(
              "font-display text-3xl tabular-nums sm:text-4xl",
              entry.rank <= 3 ? "text-ink" : "text-ink-faint"
            )}
          >
            <span className="sr-only">Rank </span>
            {entry.rank}
          </p>
          <CharacterCrest
            alignment={entry.alignment}
            className="hidden size-14 rounded-control sm:block"
          />
          <div className="min-w-0">
            <Link
              href={`/characters/${entry.id}`}
              className="font-display text-xl text-ink [overflow-wrap:anywhere] underline-offset-4 hover:underline sm:text-2xl"
            >
              {entry.name}
            </Link>
            {entry.playerName ? (
              <p className="text-sm text-ink-muted [overflow-wrap:anywhere]">
                by {entry.playerName}
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <AlignmentBadge alignment={entry.alignment} />
              <RarityBadge tier={entry.rarity as RarityTier}>
                {capitalize(entry.rarity)}
              </RarityBadge>
            </div>
          </div>
          <div className="text-right">
            <p className="font-display text-3xl text-ink tabular-nums sm:text-4xl">
              <span className="sr-only">Score </span>
              {entry.score}
            </p>
            <p className="text-xs text-ink-faint">
              <time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
