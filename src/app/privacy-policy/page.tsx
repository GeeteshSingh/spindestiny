import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What data SpinDestiny collects, why, and what you can do about it.",
};

export default function PrivacyPolicyPage() {
  return (
    <DocumentPage
      title="Privacy policy"
      draft
      lead="What we collect, why we collect it, and your choices."
    >
      <h2>What the site collects today</h2>
      <p>
        SpinDestiny has no accounts and no forms. It doesn&apos;t ask for your name, email address
        or phone number. There are no analytics or advertising scripts.
      </p>
      <h3>When you create a character</h3>
      <ul>
        <li>
          <strong>Your character.</strong> When you start, our server decides and stores your whole
          character: a generated name, alignment, stats, traits, score and rarity. None of it comes
          from you.
        </li>
        <li>
          <strong>A session cookie</strong> (<code>sd_session</code>) so you can resume an
          unfinished character for up to 7 days. Details are in the{" "}
          <Link href="/cookie-policy">cookie policy</Link>.
        </li>
        <li>
          <strong>Your IP address, briefly, to limit abuse.</strong> We count how many characters
          are started from an address. We store a keyed hash of the address, not the address itself,
          and only for the length of the counting window (at most an hour). It is not saved in our
          database.
        </li>
      </ul>
      <h3>How long we keep it</h3>
      <ul>
        <li>
          <strong>Unfinished characters</strong> can be resumed for 7 days. After that they expire,
          and they are deleted 30 days later.
        </li>
        <li>
          <strong>Completed characters</strong> are kept and are public: they can be retrieved by
          their id, and they will be shown on public character pages and leaderboards. They contain
          no personal information.
        </li>
      </ul>
      <p>
        Like any website, the hosting provider that serves these pages may keep technical request
        logs, such as IP address, browser type and the page requested, to operate and secure the
        service.
      </p>

      <h2>What will change before launch</h2>
      <p>Before launch, this policy will be completed with, at minimum:</p>
      <ul>
        <li>The operator&apos;s identity and a grievance contact.</li>
        <li>How to ask for a character to be removed.</li>
        <li>Any advertising, analytics or payment providers, and what they receive.</li>
      </ul>
      <p>
        Nothing non-essential will be switched on before you&apos;ve had a chance to agree or
        refuse.
      </p>
    </DocumentPage>
  );
}
