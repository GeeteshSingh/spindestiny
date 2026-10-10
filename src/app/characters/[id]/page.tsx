import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ReportCharacter } from "@/components/admin/admin-actions";
import { CharacterCard } from "@/components/character/character-card";
import { ShareButton } from "@/components/spin/share-button";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import type { PublicCharacter } from "@/lib/characters/public-view";
import { pathLabel, toCharacterCardData } from "@/lib/client/character-card-data";
import { formatDate, withArticle } from "@/lib/format";
import { getCharacterRanks, getPublicCharacter, publicOrigin } from "@/lib/server/public-data";

type Props = { params: Promise<{ id: string }> };

function describe(c: PublicCharacter): string {
  const base = `${c.name} is ${withArticle(`${c.rarity} ${c.alignment}`)} from SpinDestiny with a final score of ${c.score}.`;
  return c.antiheroPath ? `${base} ${pathLabel(c.antiheroPath)}.` : base;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const character = await getPublicCharacter(id);
  // The layout answers 404; never describe a non-public id.
  if (!character) return { robots: { index: false } };
  const url = `${await publicOrigin()}/characters/${character.id}`;
  const description = describe(character);
  return {
    title: character.name,
    description,
    alternates: { canonical: url },
    openGraph: { type: "profile", url, title: character.name, description },
    twitter: { card: "summary_large_image", title: character.name, description },
  };
}

export default async function CharacterPage({ params }: Props) {
  const { id } = await params;
  const character = await getPublicCharacter(id);
  if (!character) notFound();
  const [ranks, origin] = await Promise.all([getCharacterRanks(id), publicOrigin()]);
  const sideBoard = character.alignment === "hero" ? "heroes" : "villains";

  return (
    <Container className="py-12 sm:py-16">
      <CharacterCard character={toCharacterCardData(character)} headingLevel="h1" />

      <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-start">
        <dl className="grid gap-4 sm:grid-cols-3" data-testid="character-facts">
          <div>
            <dt className="text-sm text-ink-faint">Created</dt>
            <dd className="font-bold text-ink">
              <time dateTime={character.createdAt}>{formatDate(character.createdAt)}</time>
            </dd>
          </div>
          {ranks.all !== null ? (
            <div>
              <dt className="text-sm text-ink-faint">All characters</dt>
              <dd className="font-bold text-ink">
                <Link href="/leaderboards" className="underline-offset-4 hover:underline">
                  Rank <span className="tabular-nums">{ranks.all}</span>
                </Link>
              </dd>
            </div>
          ) : null}
          {ranks.side !== null ? (
            <div>
              <dt className="text-sm text-ink-faint">
                {character.alignment === "hero" ? "Heroes" : "Villains"}
              </dt>
              <dd className="font-bold text-ink">
                <Link
                  href={`/leaderboards/${sideBoard}`}
                  className="underline-offset-4 hover:underline"
                >
                  Rank <span className="tabular-nums">{ranks.side}</span>
                </Link>
              </dd>
            </div>
          ) : null}
        </dl>

        <ShareButton
          url={`${origin}/characters/${character.id}`}
          title={`${character.name} | SpinDestiny`}
          text={`Meet ${character.name}, ${withArticle(`${character.rarity} ${character.alignment}`)} from SpinDestiny.`}
        />
      </div>

      <p className="mt-6 max-w-[60ch] text-sm text-ink-faint">
        Ranks are positions on the current season&apos;s leaderboards right now and can move as new
        characters are completed. Score and rarity never change.
      </p>

      <div className="mt-6">
        <ReportCharacter id={character.id} />
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink href="/spin">Create your own character</ButtonLink>
        <ButtonLink href="/leaderboards" variant="secondary">
          Browse leaderboards
        </ButtonLink>
      </div>
    </Container>
  );
}
