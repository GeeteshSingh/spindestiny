import type { Metadata } from "next";
import { DocumentPage } from "@/components/layout/document-page";

export const metadata: Metadata = {
  title: "Refunds and donations",
  description: "SpinDestiny is free to play. How optional donations will work.",
};

export default function RefundPolicyPage() {
  return (
    <DocumentPage
      title="Refunds and donations"
      draft
      lead="Playing is free, so there is nothing to refund for gameplay."
    >
      <h2>Gameplay</h2>
      <p>
        SpinDestiny doesn&apos;t sell anything. Spins, characters and leaderboard places are free
        and can&apos;t be bought.
      </p>

      <h2>Donations</h2>
      <p>
        The site doesn&apos;t accept donations or payments of any kind today. If a voluntary UPI
        donation option is added, it won&apos;t buy a character, better odds or a higher rank. This
        page will then explain who receives the money, whether and how a donation can be refunded,
        and how to ask.
      </p>
    </DocumentPage>
  );
}
