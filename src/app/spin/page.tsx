import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { DestinyWheel } from "@/components/ui/destiny-wheel";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { wheelIcons } from "@/components/ui/wheel-icons";
import { wheels } from "@/config/wheels";
import { cn } from "@/lib/cn";

export const metadata: Metadata = {
  title: "Create your character",
  description: "Spin eleven wheels to generate a free fictional hero or villain.",
};

export default function SpinPage() {
  return (
    <>
      <PageHeader
        title="Create your character"
        lead="Spin each wheel in any order. When the last one stops, your character is revealed."
      >
        <Notice tone="unavailable" title="Spinning isn't open yet" className="mt-6 max-w-2xl">
          The wheels below show how the spinner will be laid out. The generator that decides results
          is being built next, so the spin buttons are switched off for now.
        </Notice>
      </PageHeader>

      <Container className="grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start">
        <section aria-labelledby="board-title">
          <h2 id="board-title" className="sr-only">
            Wheels
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-3">
            {wheels.map((wheel) => {
              const Icon = wheelIcons[wheel.id];
              const isStat = wheel.kind === "stat";
              return (
                <li
                  key={wheel.id}
                  className={cn(
                    "flex flex-col gap-4 rounded-card border bg-surface p-5",
                    isStat ? "border-hero/25" : "border-villain/25"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "flex size-10 items-center justify-center rounded-full",
                        isStat ? "bg-hero-soft text-hero" : "bg-villain-soft text-villain"
                      )}
                    >
                      {Icon ? <Icon aria-hidden className="size-5" /> : null}
                    </span>
                    <h3 className="min-w-0 font-bold text-ink [overflow-wrap:anywhere]">
                      {wheel.label}
                    </h3>
                  </div>
                  <p className="flex-1 text-sm text-ink-muted">{wheel.description}</p>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                    <span className="text-ink-faint">Not spun</span>
                    <Button variant="secondary" disabled aria-describedby="spin-status">
                      Spin {wheel.label.toLowerCase()}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p id="spin-status" className="sr-only">
            Spinning is not available yet.
          </p>
        </section>

        <aside
          aria-labelledby="progress-title"
          className="rounded-card border border-line bg-night-deep p-6 lg:sticky lg:top-24"
        >
          <h2 id="progress-title" className="font-display text-2xl font-bold text-ink">
            Your progress
          </h2>
          <DestinyWheel drift={false} className="mx-auto mt-4 w-48 opacity-60" />
          <p className="mt-4 text-center text-ink-muted">
            <span className="font-bold text-ink tabular-nums">0</span> of {wheels.length} wheels
            spun
          </p>
          <Button className="mt-6 w-full" size="lg" disabled aria-describedby="spin-status">
            Reveal character
          </Button>
          <p className="mt-3 text-center text-sm text-ink-faint">
            Unlocks after every wheel has stopped.
          </p>
        </aside>
      </Container>
    </>
  );
}
