import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { ContactForm } from "@/components/legal/contact-form";
import { OperatorFact } from "@/components/legal/operator-fact";
import { Notice } from "@/components/ui/notice";
import { loadMailConfig } from "@/lib/contact/service";
import { siteConfig } from "@/config/site";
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
            <>
              There&apos;s no contact form or public email address yet. You can find{" "}
              {b.operatorName} on{" "}
              <a href={siteConfig.operator.githubUrl} rel="me noopener">
                GitHub
              </a>
              .
            </>
          )}
        </Notice>
      )}

      <h2>Operator</h2>
      <ul>
        <li>Operator: {b.operatorName}</li>
        <li>
          GitHub:{" "}
          <a href={siteConfig.operator.githubUrl} rel="me noopener">
            {siteConfig.operator.githubUrl.replace("https://", "")}
          </a>
        </li>
        <li>
          Address: <OperatorFact value={b.operatorAddress} />
        </li>
        <li>
          Support email: <OperatorFact value={b.supportEmail} />
        </li>
        {b.supportPhone ? <li>Phone: {b.supportPhone}</li> : null}
        {b.grievanceOfficer ? (
          <li>
            Grievance officer: {b.grievanceOfficer}
            {b.grievanceEmail ? <> ({b.grievanceEmail})</> : null}
          </li>
        ) : (
          <li>
            Complaints and data requests:{" "}
            {b.supportEmail ? (
              <a href={`mailto:${b.supportEmail}`}>{b.supportEmail}</a>
            ) : (
              <OperatorFact value={null} />
            )}
          </li>
        )}
      </ul>

      <h2>Reporting a character</h2>
      <p>
        Every public character page has a &ldquo;Report this character&rdquo; option. See also the{" "}
        <Link href="/privacy-policy">privacy policy</Link> for data requests.
      </p>
    </DocumentPage>
  );
}
