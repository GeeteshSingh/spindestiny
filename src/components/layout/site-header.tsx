"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { primaryNav } from "@/config/site";
import { cn } from "@/lib/cn";
import { buttonClasses } from "../ui/button";
import { Container } from "../ui/container";
import { Wordmark } from "./wordmark";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuId = useId();

  // Close the mobile menu after navigating.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const links = primaryNav.filter((l) => l.href !== "/spin");

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-night/85 backdrop-blur-md">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Wordmark />

        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={isActive(pathname, link.href) ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-control px-3 font-bold text-ink-muted transition-colors hover:text-ink",
                    "aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-hero aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8"
                  )}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="ml-2">
              <Link href="/spin" className={buttonClasses({ size: "md" })}>
                Create your character
              </Link>
            </li>
          </ul>
        </nav>

        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-control border border-line text-ink md:hidden"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        </button>
      </Container>

      <nav
        id={menuId}
        aria-label="Main"
        hidden={!open}
        className="border-t border-line/60 bg-night md:hidden"
      >
        <Container className="py-4">
          <ul className="flex flex-col gap-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={isActive(pathname, link.href) ? "page" : undefined}
                  className="flex min-h-12 items-center rounded-control px-3 text-lg font-bold text-ink-muted hover:bg-surface hover:text-ink aria-[current=page]:bg-surface aria-[current=page]:text-ink"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/spin" className={cn(buttonClasses({ size: "lg" }), "mt-4 w-full")}>
            Create your character
          </Link>
        </Container>
      </nav>
    </header>
  );
}
