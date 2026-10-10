import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { Notice } from "@/components/ui/notice";

export const metadata: Metadata = {
  title: "Your data",
  description: "Accounts and privacy controls on SpinDestiny.",
  robots: { index: false, follow: true },
};

export default function AccountPage() {
  return (
    <DocumentPage title="Your data" lead="SpinDestiny works without an account.">
      <Notice tone="unavailable" title="Accounts aren't available" className="mb-8">
        There is no sign-up and nothing to log in to. You can play without giving us any personal
        details.
      </Notice>
      <h2>Privacy controls</h2>
      <p>
        There are no settings to change yet. The only thing stored in your browser is the{" "}
        <Link href="/cookie-policy">session cookie</Link> that lets you resume an unfinished
        character. What we keep about the characters you create is described in the{" "}
        <Link href="/privacy-policy">privacy policy</Link>.
      </p>
    </DocumentPage>
  );
}
