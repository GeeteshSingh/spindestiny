import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { Notice } from "@/components/ui/notice";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach the SpinDestiny team for support, reports and data requests.",
};

export default function ContactPage() {
  return (
    <DocumentPage
      title="Contact"
      lead="Support, abuse reports and data requests will all come through this page."
    >
      <Notice tone="unavailable" title="No contact channel is open yet" className="mb-8">
        A support email and contact form will be published here before launch. Until then there is
        no way to send us a message through the site, and we don&apos;t collect any data that would
        need a request to delete.
      </Notice>

      <h2>What you&apos;ll be able to contact us about</h2>
      <ul>
        <li>Problems with the site or your character.</li>
        <li>Reporting an offensive character name or other abuse.</li>
        <li>Questions about your data, or a request to delete it.</li>
        <li>
          Accessibility barriers. See our <Link href="/accessibility">accessibility statement</Link>
          .
        </li>
        <li>Grievances under applicable consumer or data protection law.</li>
      </ul>
    </DocumentPage>
  );
}
