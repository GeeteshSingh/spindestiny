import { AlignmentPowerGraph } from "@/components/leaderboard/alignment-power-graph";
import type { RealmPowerMeasure } from "@/lib/leaderboard/power-measure";
import { Crown, Skull, Trophy } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LeaderboardList } from "@/components/leaderboard/leaderboard-list";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { decodeCursor, encodeCursor, type LeaderboardPosition } from "@/lib/leaderboard/cursor";
import type { Board } from "@/lib/leaderboard/query";
import { getLeaderboardPage, getLeaderboardPowerMeasure, logPageError } from "@/lib/server/public-data";

export type { Board };

export type LeaderboardSearchParams = Promise<Record<string, string | string[] | undefined>>;

const tabs: { board: Board; href: string; label: string; icon: typeof Trophy }[] = [
  { board: "all", href: "/leaderboards", label: "All characters", icon: Trophy },
  { board: "heroes", href: "/leaderboards/heroes", label: "Heroes", icon: Crown },
  { board: "villains", href: "/leaderboards/villains", label: "Villains", icon: Skull },
];

const copy: Record<Board, { title: string; lead: string; empty: string }> = {
  all: {
    title: "Leaderboards",
    lead: "Every finished character, heroes, villains and antiheroes together, ranked by final score.",
    empty: "No characters have been ranked yet.",
  },
  heroes: {
    title: "Hero leaderboard",
    lead: "Heroes only, ranked by final score. Antiheroes are ranked on All characters.",
    empty: "No heroes have been ranked yet.",
  },
  villains: {
    title: "Villain leaderboard",
    lead: "Villains only, ranked by final score. Antiheroes are ranked on All characters.",
    empty: "No villains have been ranked yet.",
  },
};

export const hrefFor = (board: Board) => tabs.find((t) => t.board === board)!.href;

/** `?cursor=` → a position, null for the first page, or "invalid" (malformed or repeated). */
export function parseCursorParam(
  value: string | string[] | undefined
): LeaderboardPosition | null | "invalid" {
  if (value === undefined) return null;
  if (typeof value !== "string") return "invalid";
  return decodeCursor(value) ?? "invalid";
}

type Outcome =
  | { kind: "invalid-cursor" }
  | { kind: "error" }
  | { kind: "page"; page: Awaited<ReturnType<typeof getLeaderboardPage>>; first: boolean };

async function load(board: Board, searchParams: LeaderboardSearchParams): Promise<Outcome> {
  const cursor = parseCursorParam((await searchParams).cursor);
  if (cursor === "invalid") return { kind: "invalid-cursor" };
  try {
    return { kind: "page", page: await getLeaderboardPage(board, cursor), first: cursor === null };
  } catch (error) {
    logPageError(`leaderboard:${board}`, error);
    return { kind: "error" };
  }
}

/** The rows for one page (or the empty, invalid-cursor or error state). Streams. */
export async function LeaderboardBody({
  board,
  searchParams,
}: {
  board: Board;
  searchParams: LeaderboardSearchParams;
}) {
  const { empty } = copy[board];
  const outcome = await load(board, searchParams);
  const firstPage = hrefFor(board);

  let body: ReactNode;
  if (outcome.kind === "invalid-cursor") {
    body = (
      <Notice tone="unavailable" title="This page link isn't valid" className="max-w-2xl">
        <p>It may have been shortened or edited.</p>
        <ButtonLink href={firstPage} variant="secondary" className="mt-3">
          Go to the top of the leaderboard
        </ButtonLink>
      </Notice>
    );
  } else if (outcome.kind === "error") {
    body = (
      <div role="alert" className="max-w-2xl">
        <Notice tone="unavailable" title="The leaderboard couldn't be loaded">
          <p>Nothing has been lost. Try again in a moment.</p>
          <ButtonLink href={firstPage} variant="secondary" className="mt-3">
            Try again
          </ButtonLink>
        </Notice>
      </div>
    );
  } else if (outcome.page.entries.length === 0 && outcome.first) {
    body = (
      <div className="flex flex-col items-start gap-4 rounded-card border border-dashed border-line-strong p-6 sm:p-10">
        <Trophy aria-hidden className="size-10 text-gold" />
        <p className="text-xl font-bold text-ink">{empty}</p>
        <p className="max-w-[58ch] text-ink-muted">
          Only characters created by real spins appear here, once all 11 wheels have been revealed.
        </p>
        <ButtonLink href="/spin">Create your character</ButtonLink>
      </div>
    );
  } else {
    const { entries, next } = outcome.page;
    body = (
      <>
        {entries.length > 0 ? (
          <LeaderboardList entries={entries} />
        ) : (
          <p className="text-ink-muted">There are no more characters after this point.</p>
        )}
        <nav aria-label="Leaderboard pages" className="mt-6 flex flex-wrap items-center gap-3">
          {!outcome.first ? (
            <ButtonLink href={firstPage} variant="secondary">
              Back to the top
            </ButtonLink>
          ) : null}
          {next ? (
            <ButtonLink href={`${firstPage}?cursor=${encodeCursor(next)}`} rel="next">
              Next page
            </ButtonLink>
          ) : entries.length > 0 ? (
            <p className="text-ink-muted">You&apos;ve reached the end of the leaderboard.</p>
          ) : null}
        </nav>
      </>
    );
  }

  return body;
}

export function LeaderboardSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="sr-only">
        Loading leaderboard…
      </p>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} aria-hidden className="h-20 border-b border-line" />
      ))}
    </div>
  );
}

export function BoardTabs({ board }: { board: Board }) {
  return (
    <nav aria-label="Leaderboard views" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max min-w-full gap-4 border-b border-line sm:gap-6">
        {tabs.map((tab) => {
          const active = tab.board === board;
          const Icon = tab.icon;
          return (
            <li key={tab.board}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 font-bold whitespace-nowrap transition-colors",
                  active
                    ? "border-accent text-ink"
                    : "border-transparent text-ink-muted hover:text-ink"
                )}
              >
                <Icon aria-hidden className="size-4" />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Header, tabs and ranking rules render at once; the rows stream behind a Suspense
 * boundary keyed by the cursor, so every page change shows the skeleton.
 *
 * Deliberately not a route-level loading.tsx: with one, Firefox intermittently dropped
 * "Next page" clicks made shortly after load (same route, new search params): 4/40 lost
 * vs 0/50 with this boundary, measured on a production build (ADR-025).
 */
export async function LeaderboardView({
  board,
  searchParams,
}: {
  board: Board;
  searchParams: LeaderboardSearchParams;
}) {
  const { title, lead } = copy[board];
  const pageKey = JSON.stringify((await searchParams).cursor ?? null);

  let power: RealmPowerMeasure | null = null;
  try {
    power = await getLeaderboardPowerMeasure();
  } catch (error) {
    logPageError("leaderboard:power-measure", error);
  }

  return (
    <>
      <PageHeader title={title} lead={lead} />
      <Container>
        <BoardTabs board={board} />

        {power ? <AlignmentPowerGraph power={power} /> : null}

        <section aria-labelledby="ranking-title" className="mt-8">
          <h2 id="ranking-title" className="sr-only">
            Rankings
          </h2>
          <p className="mb-6 max-w-[68ch] text-sm text-ink-faint">
            Ranked by final score. Equal scores are ordered by when the character was generated,
            earliest first, then by character id. Ranks can move as new characters are completed.
          </p>
          <Suspense key={pageKey} fallback={<LeaderboardSkeleton />}>
            <LeaderboardBody board={board} searchParams={searchParams} />
          </Suspense>
        </section>
      </Container>
    </>
  );
}
