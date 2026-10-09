import Link from "next/link";
import { footerNav, siteConfig } from "@/config/site";
import { Container } from "../ui/container";
import { Wordmark } from "./wordmark";

export function SiteFooter() {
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
        <p>
          {siteConfig.name} is in development. Operator details will be published here before
          launch.
        </p>
      </Container>
    </footer>
  );
}
