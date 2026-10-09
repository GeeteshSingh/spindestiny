import { Crown, Skull } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { DestinyWheel } from "@/components/ui/destiny-wheel";
import { wheelIcons } from "@/components/ui/wheel-icons";
import { wheels } from "@/config/wheels";

const steps = [
  { title: "Start a session", body: "Open the spinner. It's free and you don't need an account." },
  {
    title: "Spin every wheel",
    body: "Each wheel sets one part of your character, from strength to companion.",
  },
  {
    title: "See who you became",
    body: "Your finished character is revealed with a score and a rarity.",
  },
  {
    title: "Share and compare",
    body: "Every character gets its own link and a place on the leaderboards.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section aria-labelledby="hero-title" className="overflow-hidden">
        <Container className="grid items-center gap-10 pt-10 pb-16 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:pt-20 lg:pb-24">
          <div className="motion-safe:animate-rise">
            <h1
              id="hero-title"
              className="font-display text-[clamp(2.75rem,9vw,5.5rem)] leading-[0.95] font-bold text-balance text-ink"
            >
              Spin the wheels. Find out who you become.
            </h1>
            <p className="mt-6 max-w-[46ch] text-lg text-ink-muted sm:text-xl">
              {wheels.length} wheels decide your character&apos;s alignment, stats, powers, weapon
              and companion. Hero or villain, legend or liability: you won&apos;t know until the
              last wheel stops.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/spin" size="lg">
                Create your character
              </ButtonLink>
              <ButtonLink href="/how-it-works" size="lg" variant="secondary">
                See how it works
              </ButtonLink>
            </div>
            <p className="mt-5 text-ink-faint">Free to play. No paid spins and no prizes.</p>
          </div>

          <div className="relative mx-auto w-full max-w-[22rem] sm:max-w-md lg:max-w-none">
            <div
              aria-hidden
              className="absolute inset-[12%] rounded-full bg-villain-strong/25 blur-3xl"
            />
            <DestinyWheel className="relative" />
          </div>
        </Container>
      </section>

      {/* The wheels */}
      <section
        aria-labelledby="wheels-title"
        className="border-y border-line/60 bg-night-deep/60 py-16 sm:py-20"
      >
        <Container>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <h2 id="wheels-title" className="font-display text-4xl font-bold text-ink sm:text-5xl">
              What the wheels decide
            </h2>
            <p className="max-w-[44ch] text-ink-muted">
              <span className="font-bold text-hero">Cyan wheels</span> roll a number.{" "}
              <span className="font-bold text-villain">Violet wheels</span> pick a trait. Rarity is
              worked out from the finished character, so it can&apos;t be spun directly.
            </p>
          </div>

          <ul className="mt-10 grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-x-8 gap-y-6">
            {wheels.map((wheel) => {
              const Icon = wheelIcons[wheel.id];
              const isStat = wheel.kind === "stat";
              return (
                <li key={wheel.id} className="flex gap-4 border-t border-line/70 pt-5">
                  <span
                    className={
                      isStat
                        ? "flex size-11 shrink-0 items-center justify-center rounded-full bg-hero-soft text-hero"
                        : "flex size-11 shrink-0 items-center justify-center rounded-full bg-villain-soft text-villain"
                    }
                  >
                    {Icon ? <Icon aria-hidden className="size-5" /> : null}
                  </span>
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <h3 className="font-bold text-ink">{wheel.label}</h3>
                    <p className="text-ink-muted">{wheel.description}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Container>
      </section>

      {/* Featured characters — real data only */}
      <section aria-labelledby="featured-title" className="py-16 sm:py-20">
        <Container>
          <h2 id="featured-title" className="font-display text-4xl font-bold text-ink sm:text-5xl">
            Featured characters
          </h2>
          <div className="mt-8 grid gap-6 rounded-card border border-dashed border-line-strong p-6 sm:p-10 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="text-xl font-bold text-ink">No characters have been created yet.</p>
              <p className="mt-2 max-w-[56ch] text-ink-muted">
                Featured characters come from real spins only. Once players start creating
                characters, standouts will appear here. Nothing in this space will be made up.
              </p>
            </div>
            <ButtonLink href="/characters/demo" variant="secondary">
              View a sample card
            </ButtonLink>
          </div>
        </Container>
      </section>

      {/* Heroes vs villains */}
      <section aria-labelledby="sides-title" className="pb-16 sm:pb-20">
        <Container>
          <h2 id="sides-title" className="sr-only">
            Leaderboards
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Link
              href="/leaderboards/heroes"
              className="group relative overflow-hidden rounded-card border border-hero/40 bg-gradient-to-br from-hero-soft to-surface p-8 transition-colors hover:border-hero"
            >
              <Crown aria-hidden className="size-10 text-hero" />
              <p className="mt-6 font-display text-3xl font-bold text-ink sm:text-4xl">
                Hero leaderboard
              </p>
              <p className="mt-2 max-w-[36ch] text-ink-muted">
                The highest-scoring heroes, ranked by their final score.
              </p>
              <span className="mt-6 inline-block font-bold text-hero underline-offset-4 group-hover:underline">
                View heroes
              </span>
            </Link>
            <Link
              href="/leaderboards/villains"
              className="group relative overflow-hidden rounded-card border border-villain/40 bg-gradient-to-br from-villain-soft to-surface p-8 transition-colors hover:border-villain"
            >
              <Skull aria-hidden className="size-10 text-villain" />
              <p className="mt-6 font-display text-3xl font-bold text-ink sm:text-4xl">
                Villain leaderboard
              </p>
              <p className="mt-2 max-w-[36ch] text-ink-muted">
                The most formidable villains, ranked by the same rules as heroes.
              </p>
              <span className="mt-6 inline-block font-bold text-villain underline-offset-4 group-hover:underline">
                View villains
              </span>
            </Link>
          </div>
        </Container>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-title" className="border-t border-line/60 py-16 sm:py-20">
        <Container>
          <h2 id="how-title" className="font-display text-4xl font-bold text-ink sm:text-5xl">
            How a spin works
          </h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, i) => (
              <li key={step.title} className="relative">
                <span aria-hidden className="font-display text-5xl font-bold text-villain/70">
                  {i + 1}
                </span>
                <h3 className="mt-2 text-lg font-bold text-ink">{step.title}</h3>
                <p className="mt-1 text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-10 max-w-[60ch] text-ink-muted">
            Results are decided on our server, not in your browser, and the odds will be published.{" "}
            <Link href="/how-it-works" className="font-bold text-hero underline underline-offset-4">
              Read the full rules
            </Link>
            .
          </p>
        </Container>
      </section>

      {/* Donation invitation — quiet, never required */}
      <section aria-labelledby="support-title">
        <Container>
          <div className="rounded-card border border-line bg-surface/60 p-6 sm:p-8">
            <h2 id="support-title" className="text-lg font-bold text-ink">
              Supporting the project
            </h2>
            <p className="mt-2 max-w-[62ch] text-ink-muted">
              SpinDestiny is free and will stay free to play. A voluntary UPI contribution option
              may be added later. It won&apos;t change your odds, your character or your ranking. It
              isn&apos;t available yet, and no payment details are shown until they have been
              verified.
            </p>
          </div>
        </Container>
      </section>
    </>
  );
}
