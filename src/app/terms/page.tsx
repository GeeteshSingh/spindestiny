import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for using SpinDestiny.",
};

export default function TermsPage() {
  return (
    <DocumentPage title="Terms of use" draft lead="The ground rules for playing SpinDestiny.">
      <h2>The game is free and fictional</h2>
      <p>
        Generating a character costs nothing. Characters are fictional and have no monetary value.
        They can&apos;t be bought, sold, traded or exchanged for money or prizes.
      </p>

      <h2>How results are decided</h2>
      <p>
        Results are decided by the rules published on <Link href="/how-it-works">how it works</Link>
        . Paying, donating or watching ads never changes them.
      </p>

      <h2>Behaving well</h2>
      <p>
        Don&apos;t try to tamper with results or leaderboards, overload the service, or use names
        that are abusive, hateful or impersonate someone. Content that breaks these rules may be
        removed.
      </p>

      <h2>What&apos;s still to come</h2>
      <p>
        Before launch, these terms will be completed with eligibility and age requirements,
        intellectual property, advertising and donation terms, service availability, complaint
        handling and governing law. They will be reviewed before they take effect.
      </p>
    </DocumentPage>
  );
}
