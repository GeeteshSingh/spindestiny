import Link from "next/link";
import { footerNav, siteConfig } from "@/config/site";
import { loadBusiness } from "@/lib/server/business";
import { Container } from "../ui/container";
import { Wordmark } from "./wordmark";

export function SiteFooter() {
  const b = loadBusiness();
  return (
    <footer className="mt-24 border-t border-line/60 bg-night-deep">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-xs">
          <Wordmark />
          <p className="mt-3 text-ink-muted">
            Free to play. No paid spins, no prizes, no cash-out. Every character is fictional.
          </p>
        </div>
        {footerNav.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <h2 className="font-bold text-ink">{group.title}</h2>
            <ul className="mt-3 space-y-1">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-9 items-center text-ink-muted underline-offset-4 hover:text-ink hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>
      <Container className="border-t border-line/40 py-6 text-sm text-ink-faint">
        <p data-testid="footer-operator">
          {siteConfig.name} is run by {b.operatorName} (
          <a
            href={siteConfig.operator.githubUrl}
            rel="me noopener"
            className="underline underline-offset-4"
          >
            GitHub
          </a>
          ).{" "}
          {b.supportEmail ? (
            <>
              Questions or problems:{" "}
              <a href={`mailto:${b.supportEmail}`} className="underline underline-offset-4">
                {b.supportEmail}
              </a>
              .
            </>
          ) : (
            <>
              See the{" "}
              <Link href="/contact" className="underline underline-offset-4">
                contact page
              </Link>
              .
            </>
          )}
        </p>
      </Container>
    </footer>
  );
}
