import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { OperatorFact } from "@/components/legal/operator-fact";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "About",
  description: "What SpinDestiny is, who it's for, and how it is funded.",
};

export default function AboutPage() {
  const b = loadBusiness();
  return (
    <DocumentPage
      title="About SpinDestiny"
      lead="A free character generator for people who like finding out who the dice say they are."
    >
      <h2>What it is</h2>
      <p>
        SpinDestiny turns a handful of wheel spins into an original fantasy character: a hero or a
        villain with stats, a power, a weapon and a companion. You can share your character and see
        how it ranks against everyone else&apos;s.
      </p>
      <p>
        Every name, power and piece of artwork is original. SpinDestiny isn&apos;t affiliated with
        any comic, film or game franchise.
      </p>

      <h2>How it&apos;s funded</h2>
      <p>
        Playing is free. The site may show clearly labelled advertising in future, and may offer an
        optional way to support the project through UPI. Neither ever affects gameplay. See{" "}
        <Link href="/refund-policy">refunds and donations</Link>.
      </p>

      <h2>Who runs it</h2>
      <p>
        Operated by <OperatorFact value={b.operatorName} />. Contact details are on the{" "}
        <Link href="/contact">contact page</Link>.
      </p>

      <h2>Project status</h2>
      <p>
        The site is in development. You can follow what works today on the{" "}
        <Link href="/how-it-works">how it works</Link> page.
      </p>
    </DocumentPage>
  );
}
