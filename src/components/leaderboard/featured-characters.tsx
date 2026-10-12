import Link from "next/link";
import { connection } from "next/server";
import { CharacterCrest } from "@/components/character/character-crest";
import { AlignmentBadge, RarityBadge, type RarityTier } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { capitalize } from "@/lib/format";
import type { LeaderboardEntry } from "@/lib/leaderboard/query";
import { getLeaderboardPage, logPageError } from "@/lib/server/public-data";

const boxClass =
  "grid gap-6 rounded-card border border-dashed border-line-strong p-6 sm:p-10 md:grid-cols-[1fr_auto] md:items-center";

export function FeaturedList({ entries }: { entries: LeaderboardEntry[] }) {
  return (
    <ol
      className="grid gap-px overflow-hidden rounded-card border border-line bg-line md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
      data-testid="featured-characters"
    >
      {entries.map((entry, i) => (
        <li
          key={entry.id}
          className={
            i === 0
              ? "grid gap-5 bg-surface p-6 sm:grid-cols-[9rem_minmax(0,1fr)] sm:p-8 md:row-span-2"
              : "grid grid-cols-[4.5rem_minmax(0,1fr)] gap-4 bg-night p-5"
          }
        >
          <CharacterCrest
            alignment={entry.alignment}
            className={i === 0 ? "size-28 rounded-control sm:size-36" : "size-18 rounded-control"}
          />
          <div className="min-w-0">
            <p className="text-sm text-ink-faint">
              Rank <span className="tabular-nums">{entry.rank}</span>
            </p>
            <Link
              href={`/characters/${entry.id}`}
              className={`mt-1 block font-display leading-tight text-ink [overflow-wrap:anywhere] underline-offset-4 hover:underline ${i === 0 ? "text-4xl" : "text-2xl"}`}
            >
              {entry.name}
            </Link>
            {entry.playerName ? (
              <p className="text-sm text-ink-muted">by {entry.playerName}</p>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <AlignmentBadge alignment={entry.alignment} />
              <RarityBadge tier={entry.rarity as RarityTier}>
                {capitalize(entry.rarity)}
              </RarityBadge>
            </div>
            <p className="mt-3 text-ink-muted">
              Score <span className="font-bold text-ink tabular-nums">{entry.score}</span>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function FeaturedEmpty({ unavailable = false }: { unavailable?: boolean }) {
  return (
    <div className={boxClass}>
      <div>
        <p className="text-xl font-bold text-ink">
          {unavailable
            ? "Featured characters couldn't be loaded right now."
            : "No characters have been completed yet."}
        </p>
        <p className="mt-2 max-w-[56ch] text-ink-muted">
          Featured characters are the top of the all-characters leaderboard, from real spins only.
          Nothing in this space is made up.
        </p>
      </div>
      <ButtonLink href={unavailable ? "/leaderboards" : "/spin"} variant="secondary">
        {unavailable ? "Open the leaderboards" : "Create the first one"}
      </ButtonLink>
    </div>
  );
}

export function FeaturedSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <p role="status" className="sr-only">
        Loading featured characters…
      </p>
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden className="h-40 rounded-card border border-line bg-surface" />
      ))}
    </div>
  );
}

/** The top three of the all-characters board, rendered per request. */
export async function FeaturedCharacters() {
  await connection(); // per-request data: never baked into the build
  let entries: LeaderboardEntry[];
  try {
    entries = (await getLeaderboardPage("all", null, 3)).entries;
  } catch (error) {
    logPageError("home:featured", error);
    return <FeaturedEmpty unavailable />;
  }
  if (entries.length === 0) return <FeaturedEmpty />;
  return (
    <>
      <FeaturedList entries={entries} />
      <ButtonLink href="/leaderboards" variant="secondary" className="mt-6">
        See the full leaderboard
      </ButtonLink>
    </>
  );
}
