import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { siteConfig } from "@/config/site";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "About",
  description: `What SpinDestiny is, how it stays free, and who makes it: ${siteConfig.operator.name}.`,
};

export default function AboutPage() {
  const b = loadBusiness();
  return (
    <DocumentPage
      title="About SpinDestiny"
      lead="Eleven spins decide who you are. You get no say. That's the fun part."
    >
      <h2>What it is</h2>
      <p>
        SpinDestiny turns eleven wheel spins into an original fantasy character: six stats, a
        primary power, a secondary ability, a weapon, a companion and, last of all, an alignment.
        Hero, villain or antihero, each with a short and occasionally rude commentary. Antiheroes
        then have to make one choice of their own: save mankind, or destroy it.
      </p>
      <p>
        Every finished character gets a public page to share and a place on the{" "}
        <Link href="/leaderboards">leaderboards</Link>. Every name, power and piece of artwork is
        original; SpinDestiny isn&apos;t affiliated with any comic, film or game franchise.
      </p>

      <h2>Fair by design</h2>
      <p>
        The server decides the whole character before the first wheel turns, from rules and odds
        published on <Link href="/how-it-works">how it works</Link>. The animation is the reveal,
        not the roll. The site has no way to edit a finished character; moderators can hide one that
        breaks the rules, but not change it.
      </p>

      <h2>How it&apos;s funded</h2>
      <p>
        Playing is free: no paid spins, no prizes, nothing to cash out.{" "}
        {b.donation
          ? "There's an optional way to support the project through UPI, which never affects gameplay."
          : "There are no ads and no payments today."}{" "}
        See <Link href="/refund-policy">refunds and donations</Link>.
      </p>

      <h2>Who makes it</h2>
      <p>
        SpinDestiny is made and run by {b.operatorName}, {siteConfig.operator.background}. It is
        built with Next.js, TypeScript and PostgreSQL.
      </p>
      <p>
        More of {b.operatorName}&apos;s work is on{" "}
        <a href={siteConfig.operator.githubUrl} rel="me noopener">
          GitHub
        </a>
        . Ways to get in touch are on the <Link href="/contact">contact page</Link>.
      </p>
    </DocumentPage>
  );
}
