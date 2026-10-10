import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { ConsentPreferences } from "@/components/legal/consent";
import { optionalCategories } from "@/lib/consent";

export const metadata: Metadata = {
  title: "Privacy choices",
  description: "Choose, change or withdraw consent for optional cookies.",
};

export default function PrivacyChoicesPage() {
  return (
    <DocumentPage
      title="Privacy choices"
      lead="Choose, change or withdraw your consent for optional cookies at any time."
    >
      <ConsentPreferences categories={optionalCategories()} />
      <p>
        Details of every cookie are in the <Link href="/cookie-policy">cookie policy</Link>.
      </p>
    </DocumentPage>
  );
}
