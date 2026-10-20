import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { ArenaStage } from "@/components/arena/arena-stage";
import { getPublicCharacter } from "@/lib/server/public-data";

export const metadata: Metadata = {
  title: "Battle Arena | SpinDestiny",
  description:
    "Pitch legendary Heroes against dread Villains in authoritative, deterministic combat governed by the immutable laws of SpinDestiny.",
};

type Props = {
  searchParams?: Promise<{ heroId?: string; villainId?: string }>;
};

export default async function ArenaPage({ searchParams }: Props) {
  const params = await searchParams;
  let initialHero = null;
  let initialVillain = null;

  if (params?.heroId) {
    try {
      initialHero = await getPublicCharacter(params.heroId);
    } catch {
      // Ignored if invalid
    }
  }

  if (params?.villainId) {
    try {
      initialVillain = await getPublicCharacter(params.villainId);
    } catch {
      // Ignored if invalid
    }
  }

  return (
    <main>
      <PageHeader
        title="The Battle Arena"
        lead="Select a Hero and a Villain from the realm's chronicle. The combat engine resolves their duel deterministically, turn by turn, with zero pay-to-win mechanics."
      />
      <Container className="pb-20">
        <ArenaStage initialHero={initialHero} initialVillain={initialVillain} />
      </Container>
    </main>
  );
}
