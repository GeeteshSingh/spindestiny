import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { BattleReplayView } from "@/components/battle/battle-replay-view";
import { getPublicBattle, publicOrigin } from "@/lib/server/public-data";

type Props = { params: Promise<{ publicId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { publicId } = await params;
  try {
    const battle = await getPublicBattle(publicId);
    if (!battle) return { robots: { index: false } };

    const heroName = battle.participants.hero.snapshot.name;
    const villainName = battle.participants.villain.snapshot.name;
    const winnerName =
      battle.winner.side === "HERO" ? heroName : villainName;
    const title = `${heroName} vs. ${villainName} | Battle Replay`;
    const description = `Witness the deterministic duel between ${heroName} and ${villainName}. Decided in ${battle.roundCount} rounds: Victory for ${winnerName} by ${battle.winner.victoryReason}.`;
    const url = `${await publicOrigin()}/battles/${battle.battleId}`;

    return {
      title,
      description,
      alternates: { canonical: url },
      openGraph: { type: "article", url, title, description },
      twitter: { card: "summary_large_image", title, description },
    };
  } catch {
    return { title: "Battle Replay | SpinDestiny" };
  }
}

export default async function BattlePage({ params }: Props) {
  const { publicId } = await params;
  let battle;
  try {
    battle = await getPublicBattle(publicId);
  } catch {
    notFound();
  }

  if (!battle) {
    notFound();
  }

  const heroName = battle.participants.hero.snapshot.name;
  const villainName = battle.participants.villain.snapshot.name;

  return (
    <main>
      <PageHeader
        title={`${heroName} vs ${villainName}`}
        lead="Replay the authoritative, turn-by-turn combat log. Health points and guard states are deterministically committed to the chronicle."
      />
      <Container className="pb-20">
        <BattleReplayView battle={battle} />
      </Container>
    </main>
  );
}
