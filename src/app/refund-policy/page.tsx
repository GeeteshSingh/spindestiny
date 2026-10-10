import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { OperatorFact } from "@/components/legal/operator-fact";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "Refunds and donations",
  description: "SpinDestiny is free to play. How optional, voluntary UPI support works.",
};

export default function RefundPolicyPage() {
  const b = loadBusiness();
  return (
    <DocumentPage
      title="Refunds and donations"
      draft
      effectiveDate={b.policyEffectiveDate}
      lead="Playing is free, so there is nothing to refund for gameplay."
    >
      <h2>Gameplay is free</h2>
      <p>
        SpinDestiny doesn&apos;t sell anything. Spins, characters, odds, rarity and leaderboard
        places are free and can&apos;t be bought.
      </p>

      <h2>Voluntary support</h2>
      {b.donation ? (
        <>
          <p>
            After a character is revealed you may see an optional &ldquo;Support via UPI&rdquo;
            link. Contributions go directly to <strong>{b.donation.recipient}</strong> (UPI ID{" "}
            <code>{b.donation.upiId}</code>) through your UPI app. They are voluntary, don&apos;t
            buy anything, and never change a character, its odds, rarity or ranking. They are not
            charitable donations and aren&apos;t tax-deductible.
          </p>
          <p>
            The site can&apos;t see or confirm UPI payments and keeps no record of them. If you sent
            a contribution by mistake, contact <OperatorFact value={b.supportEmail} /> with the UPI
            transaction reference; requests are handled case by case, and your UPI app or bank can
            also help with payment disputes.
          </p>
        </>
      ) : (
        <p>
          The site doesn&apos;t accept contributions today. If a voluntary UPI option is added, this
          page will name the recipient and explain how to ask about a payment made by mistake.
        </p>
      )}
      <p>
        Questions: see the <Link href="/contact">contact page</Link>.
      </p>
    </DocumentPage>
  );
}
