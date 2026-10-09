import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { DestinyWheel } from "@/components/ui/destiny-wheel";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Container className="grid items-center gap-10 py-20 md:grid-cols-[1fr_16rem]">
      <div>
        <h1 className="font-display text-4xl font-bold text-ink sm:text-5xl">
          This page doesn&apos;t exist
        </h1>
        <p className="mt-4 max-w-[52ch] text-lg text-ink-muted">
          The link may be mistyped, or the character it pointed to may have been removed.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/">Go to the home page</ButtonLink>
          <ButtonLink href="/leaderboards" variant="secondary">
            Browse leaderboards
          </ButtonLink>
        </div>
      </div>
      <DestinyWheel drift={false} className="mx-auto w-48 opacity-40 md:w-full" />
    </Container>
  );
}
