import type { ReactNode } from "react";
import { Container } from "../ui/container";
import { Notice } from "../ui/notice";
import { PageHeader } from "../ui/page-header";

/** Shared layout for long-form pages: policies, rules, statements. */
export function DocumentPage({
  title,
  lead,
  draft = false,
  children,
}: {
  title: string;
  lead?: string;
  draft?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} lead={lead}>
        {draft ? (
          <Notice tone="info" title="Draft, not yet in effect" className="mt-6 max-w-2xl">
            This page describes how SpinDestiny works today, while it is still in development. The
            full policy will be written and reviewed before launch, and its effective date will be
            shown here.
          </Notice>
        ) : null}
      </PageHeader>
      <Container>
        <div className="prose-destiny">{children}</div>
      </Container>
    </>
  );
}
