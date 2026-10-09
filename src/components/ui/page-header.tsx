import type { ReactNode } from "react";
import { Container } from "./container";

export function PageHeader({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Container className="pt-12 pb-8 sm:pt-16">
      <h1 className="font-display text-4xl leading-[1.05] font-bold text-balance text-ink sm:text-5xl lg:text-6xl">
        {title}
      </h1>
      {lead ? <p className="mt-4 max-w-[60ch] text-lg text-ink-muted">{lead}</p> : null}
      {children}
    </Container>
  );
}
