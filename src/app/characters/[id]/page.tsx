import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CharacterCard, type CharacterCardData } from "@/components/character/character-card";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Notice } from "@/components/ui/notice";

/**
 * Character pages are backed by the database in a later phase. Until then the
 * only id that resolves is "demo": a clearly labelled sample used to review
 * the card design. Every other id returns 404.
 */
const SAMPLE_ID = "demo";

const sample: CharacterCardData = {
  name: "Sample: Vessa of the Ninth Bell",
  alignment: "villain",
  rarity: "Sample rarity",
  score: null,
  stats: [
    { label: "Strength", value: 42 },
    { label: "Speed", value: 77 },
    { label: "Intelligence", value: 88 },
    { label: "Durability", value: 31 },
    { label: "Stamina", value: 56 },
    { label: "Luck", value: 12 },
  ],
  traits: [
    { label: "Primary power", value: "Echo-binding" },
    { label: "Secondary ability", value: "Lantern sight" },
    { label: "Weapon", value: "Cracked bell-hammer" },
    { label: "Companion", value: "A very judgmental moth" },
  ],
};

type Props = { params: Promise<{ id: string }> };

// Only the sample is prerendered; any other id is a 404 before rendering starts
// (a streamed notFound() would otherwise be sent with HTTP 200).
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ id: SAMPLE_ID }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (id !== SAMPLE_ID) return {};
  return {
    title: "Sample character card",
    description: "A labelled sample showing how a SpinDestiny character card will look.",
    robots: { index: false, follow: true },
  };
}

export default async function CharacterPage({ params }: Props) {
  const { id } = await params;
  if (id !== SAMPLE_ID) notFound();

  return (
    <Container className="py-12 sm:py-16">
      <h1 className="sr-only">Sample character card</h1>
      <Notice
        tone="sample"
        title="This is a sample, not a generated character"
        className="mb-8 max-w-3xl"
      >
        The name, stats and traits below were written by hand to preview the card layout. This
        character has no score or ranking and doesn&apos;t appear on any leaderboard.
      </Notice>
      <CharacterCard character={sample} />
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink href="/spin">Create your own character</ButtonLink>
        <ButtonLink href="/leaderboards" variant="secondary">
          Browse leaderboards
        </ButtonLink>
      </div>
    </Container>
  );
}
