import type { ReactNode } from "react";
import { Container } from "../ui/container";
import { PageHeader } from "../ui/page-header";

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/**
 * Shared layout for long-form pages: policies, rules, statements. Policies show their
 * effective date and, until a qualified review has happened, say so plainly rather than
 * implying legal approval (POLICY_LEGAL_REVIEW_COMPLETED).
 */
export function DocumentPage({
  title,
  lead,
  policy = false,
  effectiveDate = null,
  legalReviewCompleted = false,
  children,
}: {
  title: string;
  lead?: string;
  /** A policy page: shows the effective date and review status. */
  policy?: boolean;
  /** Policy effective date (POLICY_EFFECTIVE_DATE, YYYY-MM-DD). */
  effectiveDate?: string | null;
  legalReviewCompleted?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} lead={lead}>
        {policy ? (
          <div className="mt-6 max-w-2xl text-sm text-ink-muted" data-testid="policy-status">
            <p>
              <strong className="text-ink">Effective date:</strong>{" "}
              {effectiveDate ? formatDate(effectiveDate) : "to be confirmed"}
            </p>
            {legalReviewCompleted ? null : (
              <p className="mt-1">
                This policy describes how SpinDestiny actually works today. It hasn&apos;t had an
                independent legal review yet; if one changes anything, we&apos;ll update this page
                and its date.
              </p>
            )}
          </div>
        ) : null}
      </PageHeader>
      <Container>
        <div className="prose-destiny">{children}</div>
      </Container>
    </>
  );
}
