import { Crown, Skull, Trophy } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";

export type Board = "all" | "heroes" | "villains";

const tabs: { board: Board; href: string; label: string; icon: typeof Trophy }[] = [
  { board: "all", href: "/leaderboards", label: "All characters", icon: Trophy },
  { board: "heroes", href: "/leaderboards/heroes", label: "Heroes", icon: Crown },
  { board: "villains", href: "/leaderboards/villains", label: "Villains", icon: Skull },
];

const copy: Record<Board, { title: string; lead: string; empty: string }> = {
  all: {
    title: "Leaderboards",
    lead: "Every published character, heroes and villains together, ranked by final score.",
    empty: "No characters have been ranked yet.",
  },
  heroes: {
    title: "Hero leaderboard",
    lead: "Heroes only, ranked by final score.",
    empty: "No heroes have been ranked yet.",
  },
  villains: {
    title: "Villain leaderboard",
    lead: "Villains only, ranked by final score.",
    empty: "No villains have been ranked yet.",
  },
};

export function LeaderboardView({ board }: { board: Board }) {
  const { title, lead, empty } = copy[board];
  return (
    <>
      <PageHeader title={title} lead={lead} />
      <Container>
        <nav aria-label="Leaderboard views" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <ul className="inline-flex gap-1 rounded-control border border-line bg-night-deep p-1">
            {tabs.map((tab) => {
              const active = tab.board === board;
              const Icon = tab.icon;
              return (
                <li key={tab.board}>
                  <Link
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-2 rounded-[0.6rem] px-4 font-bold whitespace-nowrap transition-colors",
                      active ? "bg-surface-raised text-ink" : "text-ink-muted hover:text-ink"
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

        <section aria-labelledby="ranking-title" className="mt-8">
          <h2 id="ranking-title" className="sr-only">
            Rankings
          </h2>
          <div className="flex flex-col items-start gap-4 rounded-card border border-dashed border-line-strong p-6 sm:p-10">
            <Trophy aria-hidden className="size-10 text-gold" />
            <p className="text-xl font-bold text-ink">{empty}</p>
            <p className="max-w-[58ch] text-ink-muted">
              Rankings will only ever show characters created by real spins. The ranking and
              tie-break rules will be published on this page before the first character is listed.
            </p>
            <ButtonLink href="/spin">Create your character</ButtonLink>
          </div>
        </section>
      </Container>
    </>
  );
}
