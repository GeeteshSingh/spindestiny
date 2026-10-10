import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/admin/admin-actions";
import { Container } from "@/components/ui/container";
import { requireAdmin } from "@/lib/admin/server";

const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/characters", label: "Characters" },
  { href: "/admin/reels", label: "Reels" },
  { href: "/admin/analytics", label: "Analytics" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/audit", label: "Audit log" },
];

export default async function AdminConsoleLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  return (
    <Container className="py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <nav aria-label="Admin">
          <ul className="flex flex-wrap gap-4">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="font-bold text-ink underline-offset-4 hover:underline"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-3 text-sm text-ink-muted">
          <span>Signed in as {admin.email}</span>
          <SignOutButton />
        </div>
      </div>
      {children}
    </Container>
  );
}
