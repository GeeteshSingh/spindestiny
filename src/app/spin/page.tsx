import type { Metadata } from "next";
import { cookies } from "next/headers";
import { wheelPresentation } from "@/components/spin/presentation";
import { SpinExperience } from "@/components/spin/spin-experience";
import { loadBusiness, upiLink } from "@/lib/server/business";
import { qrCode } from "@/lib/server/upi-qr";
import { PageHeader } from "@/components/ui/page-header";
import { SESSION_COOKIE } from "@/lib/api/handlers";

export const metadata: Metadata = {
  title: "Create your character",
  description: "One spin, eleven results: generate a free fictional hero, villain or antihero.",
};

export default async function SpinPage() {
  // Presence only: the value is HttpOnly and never reaches the client.
  const hasSessionCookie = (await cookies()).has(SESSION_COOKIE);
  // Shown only when a valid UPI ID and recipient are configured (never invented).
  const { donation } = loadBusiness();
  return (
    <>
      <PageHeader
        title="Create your character"
        lead="Press once and watch: six stats, four traits, then the final spin decides your alignment."
      />
      <SpinExperience
        wheels={wheelPresentation()}
        hasSessionCookie={hasSessionCookie}
        support={
          donation ? { donation, link: upiLink(donation), qr: qrCode(upiLink(donation)) } : null
        }
      />
    </>
  );
}
