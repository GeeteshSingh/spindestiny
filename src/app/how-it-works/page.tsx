import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { wheels } from "@/config/wheels";
import { CURRENT_RULES } from "@/lib/generation/rules";
import { alignmentOdds, percent, scoreRange, tierOdds } from "@/lib/generation/odds";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "The eleven wheels, the exact odds, how scores and rarity are worked out, and how the leaderboards rank characters.",
};

/** Every number below is read from the versioned rules the server uses, so it can't drift. */
const rules = CURRENT_RULES;
const pct = percent;

export default function HowItWorksPage() {
  const stats = wheels.filter((w) => w.kind === "stat");
  const traitWheels = wheels.filter((w) => w.kind === "trait" && w.id !== "alignment");
  const tiers = tierOdds(rules).map((w) => ({
    ...w,
    label: wheels.find((x) => x.id === w.id)?.label ?? w.label,
  }));
  const range = scoreRange(rules);
  return (
    <DocumentPage
      title="How it works"
      lead="Eleven spins, one character, zero take-backs. Here are the rules, with the real numbers."
    >
      <h2>Eleven wheels</h2>
      <p>
        Press spin and the wheels go in a fixed order: six stats, four traits, and finally your
        alignment, saved for last because suspense is free.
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
        {traitWheels.map((w) => (
          <li key={w.id}>
            <strong>{w.label}.</strong> {w.description}
          </li>
        ))}
      </ul>

      <h2>Hero, villain or antihero</h2>
      <ul>
        {alignmentOdds(rules).map((a) => (
          <li key={a.id}>
            <strong>
              {a.label}: {a.percent}.
            </strong>{" "}
            {a.id === "hero"
              ? "Saves the day, usually on time."
              : a.id === "villain"
                ? "Has a plan, a lair and questionable hobbies."
                : "Morally flexible. Before they're finished, an antihero must choose: Save Mankind or Destroy Mankind. The choice is permanent and is part of the story, not the score."}
          </li>
        ))}
      </ul>

      <h2>The odds</h2>
      <h3>Every stat wheel</h3>
      <p>
        First a band is picked by weight, then a whole number inside that band, each equally likely.
      </p>
      <ScrollRegion label="Stat bands and their odds">
        <table>
          <caption className="sr-only">Stat bands and their odds</caption>
          <thead>
            <tr>
              <th scope="col">Band</th>
              <th scope="col">Values</th>
              <th scope="col">Chance</th>
            </tr>
          </thead>
          <tbody>
            {rules.statBands.map((b) => (
              <tr key={b.id}>
                <td>{b.label}</td>
                <td>
                  {b.min}–{b.max}
                </td>
                <td>{pct(b.weight)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollRegion>
      <h3>Trait wheels</h3>
      <p>Each trait wheel has its own options. The chance of landing in each tier:</p>
      <ScrollRegion label="Chance of each tier on each trait wheel">
        <table>
          <caption className="sr-only">Chance of each tier on each trait wheel</caption>
          <thead>
            <tr>
              <th scope="col">Wheel</th>
              {rules.tiers.map((t) => (
                <th key={t.id} scope="col">
                  {t.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tiers.map((w) => (
              <tr key={w.id}>
                <th scope="row">{w.label}</th>
                {w.tiers.map((tier) => (
                  <td key={tier.id}>
                    {tier.percent}
                    <span className="block text-xs text-ink-faint">
                      ({tier.count} option{tier.count === 1 ? "" : "s"})
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollRegion>

      <h2>Score and rarity</h2>
      <p>
        <strong>Score = the six stats added up + a bonus for each trait&apos;s tier.</strong>{" "}
        Bonuses:{" "}
        {rules.tiers.map((t, i) => (
          <span key={t.id}>
            {t.label} {t.bonus}
            {i < rules.tiers.length - 1 ? ", " : "."}
          </span>
        ))}{" "}
        That gives a score between {range.min} and {range.max}. Alignment never changes the score.
      </p>
      <ScrollRegion label="Rarity by score">
        <table>
          <caption className="sr-only">Rarity by score</caption>
          <thead>
            <tr>
              <th scope="col">Rarity</th>
              <th scope="col">Score</th>
            </tr>
          </thead>
          <tbody>
            {rules.rarities.map((r) => (
              <tr key={r.id}>
                <td>{r.label}</td>
                <td>
                  {r.minScore}–{r.maxScore}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollRegion>
      <p className="text-sm text-ink-muted">Rules version {rules.version}.</p>

      <h2>Keeping it fair</h2>
      <ul>
        <li>
          Our server decides the whole character with a cryptographically secure random number
          generator the moment you press spin. The wheels you watch only reveal what was already
          decided; they can&apos;t change it.
        </li>
        <li>Your browser can&apos;t submit a score. It&apos;s calculated on the server.</li>
        <li>
          The site has no way to edit a finished character&apos;s results. Moderators can only hide
          a character from public pages, not change it.
        </li>
        <li>No paid spins, no re-rolls, no prizes, nothing to cash out.</li>
        <li>
          If the rules ever change, there&apos;ll be a new version; existing characters keep the
          rules they were made with.
        </li>
      </ul>

      <h2>Sharing and leaderboards</h2>
      <p>
        Every finished character gets a public page you can share. The{" "}
        <Link href="/leaderboards">combined leaderboard</Link> ranks everyone by score; heroes also
        appear on the <Link href="/leaderboards/heroes">hero leaderboard</Link> and villains on the{" "}
        <Link href="/leaderboards/villains">villain leaderboard</Link>. Antiheroes, being
        antiheroes, refuse to pick a side and appear on the combined board only. When two characters
        tie, the one created first ranks higher. Moderators can remove characters that break the
        rules.
      </p>
    </DocumentPage>
  );
}
