import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { OperatorFact } from "@/components/legal/operator-fact";
import { siteConfig } from "@/config/site";
import { optionalCategories } from "@/lib/consent";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "Terms",
  description: "The ground rules for playing SpinDestiny.",
};

export default function TermsPage() {
  const b = loadBusiness();
  const ads = optionalCategories().includes("advertising");
  return (
    <DocumentPage
      title="Terms of use"
      policy
      effectiveDate={b.policyEffectiveDate}
      legalReviewCompleted={b.legalReviewCompleted}
      lead="The ground rules. Shorter than a villain's monologue, we promise."
    >
      <h2>Who we are</h2>
      <p>
        SpinDestiny is run by <OperatorFact value={b.operatorName} />. By using the site you agree
        to these terms. Nothing here takes away rights you have under consumer law that can&apos;t
        be waived.
      </p>

      <h2>Who can use it</h2>
      <p>
        SpinDestiny is intended for people aged {siteConfig.minimumAge} and over; please don&apos;t
        use it if you&apos;re younger. We don&apos;t verify ages, and there are no accounts,
        sign-ups or parental-consent process.
      </p>

      <h2>The game is free and fictional</h2>
      <p>
        Making a character costs nothing. Characters are fictional, have no monetary value, and
        can&apos;t be bought, sold, traded or exchanged for money or prizes. Any resemblance to real
        people or existing characters is coincidental (and, frankly, their problem).
      </p>

      <h2>How results are decided</h2>
      <p>
        Our server decides every result from the published rules on{" "}
        <Link href="/how-it-works">how it works</Link> before anything is shown to you. Nothing you
        do or pay changes the odds. An antihero&apos;s Save or Destroy choice is yours, is permanent
        and doesn&apos;t change score or rank. If the rules change, existing characters keep the
        rules they were made with and are never rescored.
      </p>

      <h2>Names and public characters</h2>
      <p>
        Character names come from our own word lists. Before your first spin you choose a display
        name, which is shown publicly with every character you make, on its page and on the
        leaderboards. Use a nickname rather than your full real name, and don&apos;t pick a name
        that is offensive, impersonates someone or looks official. We may block names, and
        moderators may hide a character together with its display name. Finished characters are
        public. We may also feature finished characters in short videos on SpinDestiny&apos;s own
        social media accounts; those show only the character and its results, never who made it or
        their display name.
      </p>

      <h2>Fair play and moderation</h2>
      <p>
        Don&apos;t tamper with results or leaderboards, automate requests, overload the service, try
        to get into the admin area, or misuse the report or contact options. Moderators may remove
        characters or limit access to protect the service. You can report a character from its page.
      </p>

      <h2>Intellectual property</h2>
      <p>
        The site, its artwork, word lists and code belong to the operator or its licensors. You may
        share links to your characters, and screenshots of them, for personal, non-commercial use.
      </p>

      <h2>Money</h2>
      <p>
        {ads
          ? "The site shows clearly labelled ads, only with your consent where the law requires it. "
          : "SpinDestiny shows no ads. "}
        {b.donation
          ? "You may choose to support the project through UPI; contributions are voluntary and never affect gameplay "
          : "We don't accept payments or contributions at the moment "}
        (see <Link href="/refund-policy">refunds and donations</Link>).
      </p>

      <h2>Availability and changes</h2>
      <p>
        The service is provided as it is and may change or be unavailable at times. To the extent
        the law allows, we aren&apos;t liable for losses arising from its use; nothing excludes
        liability that can&apos;t legally be excluded. We&apos;ll post changes to these terms here
        with their effective date.
      </p>

      <h2>Complaints and governing law</h2>
      <p>
        Contact us via the <Link href="/contact">contact page</Link>
        {b.grievanceOfficer ? <>; grievance officer: {b.grievanceOfficer}</> : null}. Governing law:{" "}
        <OperatorFact value={b.governingLaw} />.
      </p>
    </DocumentPage>
  );
}
