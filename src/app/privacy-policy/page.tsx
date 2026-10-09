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
        In its current development state, SpinDestiny has no accounts, no forms, no analytics and no
        advertising. The site doesn&apos;t ask for your name, email address or phone number, and it
        doesn&apos;t set cookies.
      </p>
      <p>
        Like any website, the hosting provider that serves these pages may keep technical request
        logs, such as IP address, browser type and the page requested, to operate and secure the
        service.
      </p>

      <h2>What will change before launch</h2>
      <p>
        When the character generator goes live, this policy will be updated to cover, at minimum:
      </p>
      <ul>
        <li>The temporary session used to stop the same spin from being submitted twice.</li>
        <li>The character records that appear on public pages and leaderboards.</li>
        <li>Any advertising, analytics or payment providers, and what they receive.</li>
        <li>How long data is kept, and how to ask for it to be deleted.</li>
        <li>The operator&apos;s identity and a grievance contact.</li>
      </ul>
      <p>
        Nothing non-essential will be switched on before you&apos;ve had a chance to agree or
        refuse. See the <Link href="/cookie-policy">cookie policy</Link>.
      </p>
    </DocumentPage>
  );
}
