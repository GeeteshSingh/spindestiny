import Link from "next/link";
import { Suspense } from "react";
import { FeaturedCharacters, FeaturedSkeleton } from "@/components/leaderboard/featured-characters";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { DestinyWheel } from "@/components/ui/destiny-wheel";
import { wheelIcons } from "@/components/ui/wheel-icons";
import { wheels } from "@/config/wheels";
import { loadBusiness } from "@/lib/server/business";

const stats = wheels.filter((w) => w.kind === "stat");
const traits = wheels.filter((w) => w.kind === "trait" && w.id !== "alignment");
const alignment = wheels.find((w) => w.id === "alignment");

const steps = [
  { title: "Choose a name", body: "Pick the display name your character will carry. No account." },
  { title: "Spin once", body: "Eleven wheels turn in order. The server has already decided." },
  { title: "Meet who you became", body: "Stats, traits, a score, a rarity. Alignment comes last." },
  { title: "Take your place", body: "Every character gets its own page and a line in the ledger." },
];

function WheelList({ title, items }: { title: string; items: typeof wheels }) {
  return (
    <div>
      <h3 className="font-display text-2xl text-ink">{title}</h3>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {items.map((wheel) => {
          const Icon = wheelIcons[wheel.id];
          return (
            <li key={wheel.id} className="flex gap-4 py-3">
              {Icon ? <Icon aria-hidden className="mt-1 size-5 shrink-0 text-ink-faint" /> : null}
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="font-bold text-ink">{wheel.label}</p>
                <p className="text-ink-muted">{wheel.description}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function HomePage() {
  const { donation } = loadBusiness();
  return (
    <>
      <section aria-labelledby="hero-title" className="overflow-hidden border-b border-line">
        <Container className="grid items-center gap-8 pt-10 pb-14 sm:pt-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pt-20 lg:pb-24">
          <div className="motion-safe:animate-rise">
            <h1
              id="hero-title"
              className="font-display text-[clamp(2.9rem,9vw,6rem)] leading-[0.92] text-balance text-ink"
            >
              Spin the wheels. Find out who you become.
            </h1>
            <p className="mt-6 max-w-[44ch] text-lg text-ink-muted sm:text-xl">
              {wheels.length} wheels decide your character&apos;s stats, powers, weapon, companion
              and, last of all, whether it is a hero, a villain or something in between.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <ButtonLink href="/spin" size="lg">
                Create your character
              </ButtonLink>
              <Link
                href="/how-it-works"
                className="font-bold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-accent"
              >
                See how it works
              </Link>
            </div>
            <p className="mt-5 text-ink-faint">Free to play. No paid spins and no prizes.</p>
          </div>
          <DestinyWheel className="mx-auto w-full max-w-[21rem] sm:max-w-md lg:mr-[-12%] lg:max-w-none" />
        </Container>
      </section>

      <section aria-labelledby="wheels-title" className="py-16 sm:py-20">
        <Container className="grid gap-10 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:gap-16">
          <div>
            <h2 id="wheels-title" className="font-display text-4xl text-ink sm:text-5xl">
              What the wheels decide
            </h2>
            <p className="mt-4 text-ink-muted">
              Six wheels roll a number, four pick a trait, and the last one names your side. Rarity
              is worked out from the finished character, so it can&apos;t be spun directly.
            </p>
            {alignment ? (
              <p className="mt-6 border-l-2 border-accent pl-4 text-ink">
                <span className="font-bold">{alignment.label}</span>: {alignment.description}
              </p>
            ) : null}
          </div>
          <div className="grid gap-10 md:grid-cols-2">
            <WheelList title="Six stats" items={stats} />
            <WheelList title="Four traits" items={traits} />
          </div>
        </Container>
      </section>

      <section aria-labelledby="featured-title" className="border-t border-line py-16 sm:py-20">
        <Container>
          <h2 id="featured-title" className="font-display text-4xl text-ink sm:text-5xl">
            Top of the ledger
          </h2>
          <div className="mt-8">
            <Suspense fallback={<FeaturedSkeleton />}>
              <FeaturedCharacters />
            </Suspense>
          </div>
        </Container>
      </section>

      <section aria-labelledby="sides-title" className="border-y border-line">
        <h2 id="sides-title" className="sr-only">
          Leaderboards
        </h2>
        <Container className="grid md:grid-cols-2 md:divide-x md:divide-line">
          <Link
            href="/leaderboards/heroes"
            className="group block border-b border-line py-10 md:border-b-0 md:pr-10"
          >
            <p className="font-display text-4xl text-hero sm:text-5xl">Heroes</p>
            <p className="mt-2 max-w-[36ch] text-ink-muted">
              The highest-scoring heroes, ranked by their final score.
            </p>
            <span className="mt-5 inline-block font-bold text-ink underline decoration-line-strong underline-offset-4 group-hover:decoration-accent">
              Hero leaderboard
            </span>
          </Link>
          <Link href="/leaderboards/villains" className="group block py-10 md:pl-10">
            <p className="font-display text-4xl text-villain sm:text-5xl">Villains</p>
            <p className="mt-2 max-w-[36ch] text-ink-muted">
              The most formidable villains, ranked by the same rules.
            </p>
            <span className="mt-5 inline-block font-bold text-ink underline decoration-line-strong underline-offset-4 group-hover:decoration-accent">
              Villain leaderboard
            </span>
          </Link>
        </Container>
      </section>

      <section aria-labelledby="how-title" className="py-16 sm:py-20">
        <Container>
          <h2 id="how-title" className="font-display text-4xl text-ink sm:text-5xl">
            How a spin works
          </h2>
          <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, i) => (
              <li key={step.title} className="border-t border-line-strong pt-4">
                <span aria-hidden className="font-display text-5xl text-ink-faint">
                  {i + 1}
                </span>
                <h3 className="mt-2 text-lg font-bold text-ink">{step.title}</h3>
                <p className="mt-1 text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 max-w-[60ch] text-ink-muted">
            Results are decided on our server, not in your browser, and every odd is published.{" "}
            <Link
              href="/how-it-works"
              className="font-bold text-ink underline decoration-accent underline-offset-4"
            >
              Read the full rules
            </Link>
            .
          </p>
        </Container>
      </section>

      {donation ? (
        <section aria-labelledby="support-title" className="border-t border-line py-10">
          <Container className="flex flex-col gap-2">
            <h2 id="support-title" className="shrink-0 font-bold text-ink">
              Supporting the project
            </h2>
            <p className="text-ink-muted">
              SpinDestiny is free and stays free. If you&apos;d like to chip in, there&apos;s a{" "}
              <Link href="/refund-policy#support" className="text-ink underline underline-offset-4">
                voluntary UPI option
              </Link>
              . It never changes your odds, your character or your ranking.
            </p>
          </Container>
        </section>
      ) : null}
    </>
  );
}
