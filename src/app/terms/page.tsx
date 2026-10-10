import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { OperatorFact } from "@/components/legal/operator-fact";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for using SpinDestiny.",
};

export default function TermsPage() {
  const b = loadBusiness();
  return (
    <DocumentPage
      title="Terms of use"
      draft
      effectiveDate={b.policyEffectiveDate}
      lead="The ground rules for playing SpinDestiny."
    >
      <h2>Who we are</h2>
      <p>
        SpinDestiny is operated by <OperatorFact value={b.operatorName} />. By using the site you
        agree to these terms. Nothing here limits rights you have under consumer law that can&apos;t
        be waived.
      </p>

      <h2>Who can use it</h2>
      <p>
        SpinDestiny is a fictional, free game without accounts. It is intended for a general
        audience; if you are under the age at which you can agree to online terms where you live,
        use it with a parent&apos;s or guardian&apos;s permission. (Age requirements are pending
        legal review.)
      </p>

      <h2>The game is free and fictional</h2>
      <p>
        Generating a character costs nothing. Characters are fictional, have no monetary value, and
        can&apos;t be bought, sold, traded or exchanged for money or prizes. Any resemblance to real
        people or existing characters is coincidental.
      </p>

      <h2>How results are decided</h2>
      <p>
        Our server decides every result using the rules published on{" "}
        <Link href="/how-it-works">how it works</Link> and in the game rules, before anything is
        shown. Paying, donating or watching ads never changes them. An antihero&apos;s Save or
        Destroy choice is yours, is permanent, and doesn&apos;t change score or rank. We may publish
        new rule versions; existing characters keep the rules they were created with and are never
        rescored.
      </p>

      <h2>Names and public characters</h2>
      <p>
        Character names are generated from our own word lists; you can&apos;t enter text. Completed
        characters are public on their page and on leaderboards. The operator may also feature
        completed characters in short videos on its own social media accounts (such as Instagram).
        These videos show only the character and its results, never who created it.
      </p>

      <h2>Acceptable use and moderation</h2>
      <p>
        Don&apos;t tamper with results or leaderboards, automate requests, overload the service, try
        to access the admin area, or misuse the report or contact forms. Moderators may hide
        characters or restrict access to protect the service; you can report a character from its
        page.
      </p>

      <h2>Intellectual property</h2>
      <p>
        The site, its artwork, word lists and code belong to the operator or its licensors. You may
        share links to your characters and screenshots of them for personal, non-commercial use.
      </p>

      <h2>Advertising and voluntary support</h2>
      <p>
        The site may show clearly labelled ads, only with consent where the law requires it. You may
        choose to support the project via UPI; contributions are voluntary and unrelated to gameplay
        (see <Link href="/refund-policy">refunds and donations</Link>).
      </p>

      <h2>Availability and changes</h2>
      <p>
        The service is provided as it is and may change or be unavailable at times. To the extent
        the law allows, we aren&apos;t liable for losses arising from its use; nothing excludes
        liability that can&apos;t legally be excluded. We will post changes to these terms here with
        their effective date.
      </p>

      <h2>Complaints and governing law</h2>
      <p>
        Contact us via the <Link href="/contact">contact page</Link>; grievance officer:{" "}
        <OperatorFact value={b.grievanceOfficer} />. Governing law:{" "}
        <OperatorFact value={b.governingLaw} />.
      </p>
    </DocumentPage>
  );
}
