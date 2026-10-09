import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <Container className="py-20">
      <Lock aria-hidden className="size-10 text-ink-faint" />
      <h1 className="mt-6 font-display text-4xl font-bold text-ink sm:text-5xl">
        Admin tools aren&apos;t available
      </h1>
      <p className="mt-4 max-w-[52ch] text-lg text-ink-muted">
        This area is for site moderators. Sign-in and moderation tools haven&apos;t been built yet,
        so there is nothing to access here.
      </p>
      <ButtonLink href="/" variant="secondary" className="mt-8">
        Go to the home page
      </ButtonLink>
    </Container>
  );
}
