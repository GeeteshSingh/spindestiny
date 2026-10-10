import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/admin-actions";
import { Container } from "@/components/ui/container";
import { optionalAdmin } from "@/lib/admin/server";

export const metadata: Metadata = { title: "Sign in" };

export default async function AdminLoginPage() {
  if (await optionalAdmin()) redirect("/admin");
  return (
    <Container className="py-16">
      <h1 className="font-display text-4xl font-bold text-ink sm:text-5xl">Moderator sign-in</h1>
      <p className="mt-4 mb-8 max-w-[52ch] text-ink-muted">
        For site moderators only. Accounts are created by the operator; there is no public sign-up.
      </p>
      <LoginForm />
    </Container>
  );
}
