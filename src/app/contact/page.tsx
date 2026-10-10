import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { ContactForm } from "@/components/legal/contact-form";
import { OperatorFact } from "@/components/legal/operator-fact";
import { Notice } from "@/components/ui/notice";
import { loadMailConfig } from "@/lib/contact/service";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach SpinDestiny for support, abuse reports, data requests and grievances.",
};

export default function ContactPage() {
  const b = loadBusiness();
  const formAvailable = loadMailConfig() !== null;
  return (
    <DocumentPage
      title="Contact"
      lead="Support, abuse reports, accessibility barriers, data requests and grievances."
    >
      {formAvailable ? (
        <ContactForm />
      ) : (
        <Notice tone="unavailable" title="The contact form isn't available" className="mb-8">
          {b.supportEmail ? (
            <>
              Email us at <a href={`mailto:${b.supportEmail}`}>{b.supportEmail}</a>.
            </>
          ) : (
            <>No contact channel has been published yet; it is required before launch.</>
          )}
        </Notice>
      )}

      <h2>Operator</h2>
      <ul>
        <li>
          Operator: <OperatorFact value={b.operatorName} />
        </li>
        <li>
          Address: <OperatorFact value={b.operatorAddress} />
        </li>
        <li>
          Support email: <OperatorFact value={b.supportEmail} />
        </li>
        {b.supportPhone ? <li>Phone: {b.supportPhone}</li> : null}
        <li>
          Grievance officer: <OperatorFact value={b.grievanceOfficer} /> (
          <OperatorFact value={b.grievanceEmail} />)
        </li>
      </ul>

      <h2>Reporting a character</h2>
      <p>
        Every public character page has a &ldquo;Report this character&rdquo; option. See also the{" "}
        <Link href="/privacy-policy">privacy policy</Link> for data requests.
      </p>
    </DocumentPage>
  );
}
