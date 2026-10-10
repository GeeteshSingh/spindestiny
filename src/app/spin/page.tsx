import type { Metadata } from "next";
import { cookies } from "next/headers";
import { wheelPresentation } from "@/components/spin/presentation";
import { SpinExperience } from "@/components/spin/spin-experience";
import { PageHeader } from "@/components/ui/page-header";
import { SESSION_COOKIE } from "@/lib/api/handlers";

export const metadata: Metadata = {
  title: "Create your character",
  description: "Spin eleven wheels to generate a free fictional hero or villain.",
};

export default async function SpinPage() {
  // Presence only: the value is HttpOnly and never reaches the client.
  const hasSessionCookie = (await cookies()).has(SESSION_COOKIE);
  return (
    <>
      <PageHeader
        title="Create your character"
        lead="Spin each wheel in any order. When the last one stops, your character is revealed."
      />
      <SpinExperience wheels={wheelPresentation()} hasSessionCookie={hasSessionCookie} />
    </>
  );
}
