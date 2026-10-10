import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { wheels } from "@/config/wheels";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "How SpinDestiny generates characters, keeps results fair, and ranks the leaderboards.",
};

export default function HowItWorksPage() {
  const stats = wheels.filter((w) => w.kind === "stat");
  const traits = wheels.filter((w) => w.kind === "trait");
  return (
    <DocumentPage
      title="How it works"
      lead="The rules of the game, written down. If anything here changes, this page will say what changed and when."
    >
      <h2>The wheels</h2>
      <p>
        A character is built from {wheels.length} wheels. Six of them roll a number for a stat, and
        five pick a trait.
      </p>
      <h3>Stats</h3>
      <ul>
        {stats.map((w) => (
          <li key={w.id}>
            <strong>{w.label}.</strong> {w.description}
          </li>
        ))}
      </ul>
      <h3>Traits</h3>
      <ul>
        {traits.map((w) => (
          <li key={w.id}>
            <strong>{w.label}.</strong> {w.description}
          </li>
        ))}
      </ul>

      <h2>Score and rarity</h2>
      <p>
        When every wheel has stopped, your character gets a score worked out from their stats and a
        rarity based on the finished build. The exact formula, the possible values on each wheel and
        their odds will be published here when the generator goes live. They will be versioned, so a
        change to the odds never rewrites characters that already exist.
      </p>

      <h2>Keeping it fair</h2>
      <ul>
        <li>
          Results are decided on our server using a secure random number generator. The wheel
          animation only shows the result; it never decides it.
        </li>
        <li>
          Your browser can&apos;t submit a score. Scores are calculated on the server from the
          stored result.
        </li>
        <li>Once a character is published, its stats can&apos;t be edited by anyone.</li>
        <li>
          Playing is free. There are no paid spins, no paid re-rolls, no prizes and nothing to cash
          out.
        </li>
        <li>
          Optional donations, if offered, never change your odds, your character or your ranking.
        </li>
      </ul>

      <h2>Sharing and leaderboards</h2>
      <p>
        Each character gets a public page you can share. Every character appears on the{" "}
        <Link href="/leaderboards">combined leaderboard</Link>. Heroes also appear on the{" "}
        <Link href="/leaderboards/heroes">hero</Link> leaderboard and villains on the{" "}
        <Link href="/leaderboards/villains">villain</Link> leaderboard. Antiheroes appear on the
        combined leaderboard only. An antihero chooses to save or destroy mankind before the
        character is finished; that choice is part of the story and never changes the score.
        Character names that break the rules can be removed by moderators.
      </p>

      <h2>What&apos;s available today</h2>
      <p>
        SpinDestiny is still being built. You can create characters today: spinning, resuming an
        unfinished character and sharing a finished one all work. Public character pages and the
        leaderboard pages are next; until they launch, those pages say so rather than showing
        made-up results.
      </p>
    </DocumentPage>
  );
}
