import type { Metadata } from "next";
import { DocumentPage } from "@/components/layout/document-page";

export const metadata: Metadata = {
  title: "Cookie policy",
  description: "Which cookies and similar technologies SpinDestiny uses.",
};

export default function CookiePolicyPage() {
  return (
    <DocumentPage
      title="Cookie policy"
      draft
      lead="An honest list of what the site stores in your browser."
    >
      <h2>Cookies in use today</h2>
      <p>
        <strong>None.</strong> The current version of SpinDestiny sets no cookies, uses no local
        storage for tracking, and loads no analytics, advertising or social media scripts. Fonts are
        served from our own domain, not from a third party.
      </p>

      <h2>When this changes</h2>
      <p>
        The character generator will need one essential cookie to recognise your spin session so
        that a result isn&apos;t created twice. It will be listed here with its purpose and duration
        before it&apos;s used.
      </p>
      <p>
        If advertising or analytics are ever added, they will stay off until you choose to allow
        them, and you&apos;ll be able to change that choice at any time.
      </p>
    </DocumentPage>
  );
}
