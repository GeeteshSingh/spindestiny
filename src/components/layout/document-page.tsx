import type { ReactNode } from "react";
import { Container } from "../ui/container";
import { Notice } from "../ui/notice";
import { PageHeader } from "../ui/page-header";

/** Shared layout for long-form pages: policies, rules, statements. */
export function DocumentPage({
  title,
  lead,
  draft = false,
  effectiveDate = null,
  children,
}: {
  title: string;
  lead?: string;
  draft?: boolean;
  /** Policy effective date (POLICY_EFFECTIVE_DATE), shown when configured. */
  effectiveDate?: string | null;
  children: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} lead={lead}>
        {draft ? (
          <Notice tone="info" title="Draft, pending legal review" className="mt-6 max-w-2xl">
            This page accurately describes how SpinDestiny works today, but it hasn&apos;t been
            reviewed by a lawyer yet and isn&apos;t in effect.{" "}
            {effectiveDate
              ? `Planned effective date: ${effectiveDate}.`
              : "Its effective date will be shown here."}
          </Notice>
        ) : null}
      </PageHeader>
      <Container>
        <div className="prose-destiny">{children}</div>
      </Container>
    </>
  );
}
