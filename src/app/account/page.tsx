import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { OperatorFact } from "@/components/legal/operator-fact";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "Your data",
  description: "What SpinDestiny keeps about you (very little) and how to ask about it.",
  robots: { index: false, follow: true },
};

export default function AccountPage() {
  const b = loadBusiness();
  return (
    <DocumentPage
      title="Your data"
      lead="No accounts, no profiles, no passwords. Here's what that means for your data."
    >
      <h2>What we have</h2>
      <p>
        Playing never asks who you are. Your characters are stored without any link to you, apart
        from a session cookie in your browser that lets you finish an unfinished character within 7
        days. The <Link href="/privacy-policy">privacy policy</Link> lists everything in detail.
      </p>

      <h2>Asking about your data</h2>
      <p>
        To ask what we hold, have something corrected, or have a character removed, email{" "}
        {b.supportEmail ? (
          <a href={`mailto:${b.supportEmail}`}>{b.supportEmail}</a>
        ) : (
          <OperatorFact value={null} />
        )}{" "}
        with a link to the character (it&apos;s on the character&apos;s page). We can take a
        character off its public page and the leaderboards straight away; deleting it completely is
        done by hand. We&apos;ll only ask for what we need to find the right character, such as its
        link or roughly when you made it.
      </p>

      <h2>On this device</h2>
      <p>
        Clearing this site&apos;s cookies and site data in your browser removes the session cookie
        and your sound setting. You&apos;ll lose the ability to resume an unfinished character; any
        finished character stays public.
      </p>
    </DocumentPage>
  );
}
