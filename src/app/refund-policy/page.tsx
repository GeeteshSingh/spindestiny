import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { OperatorFact } from "@/components/legal/operator-fact";
import { SupportSection } from "@/components/legal/support-section";
import { loadBusiness, upiLink } from "@/lib/server/business";
import { qrCode } from "@/lib/server/upi-qr";

export const metadata: Metadata = {
  title: "Refunds and donations",
  description: "SpinDestiny is free to play. How optional, voluntary UPI support works.",
};

export default function RefundPolicyPage() {
  const b = loadBusiness();
  return (
    <DocumentPage
      title="Refunds and donations"
      policy
      legalReviewCompleted={b.legalReviewCompleted}
      effectiveDate={b.policyEffectiveDate}
      lead="Playing is free, so there is nothing to refund for gameplay."
    >
      <h2>Gameplay is free</h2>
      <p>
        SpinDestiny doesn&apos;t sell anything. Spins, characters, odds, rarity and leaderboard
        places are free and can&apos;t be bought.
      </p>

      <h2 id="support">Voluntary support</h2>
      {b.donation ? (
        <>
          <p>
            You can support SpinDestiny with a voluntary UPI payment of any amount. It goes directly
            to the UPI ID <code>{b.donation.upiId}</code>
            {b.donation.recipient ? <> ({b.donation.recipient})</> : null} through your own UPI app.
            It doesn&apos;t buy anything and never changes a character, the odds, rarity or
            rankings. It isn&apos;t a charitable donation, and no receipt or tax certificate is
            issued.
          </p>
          <div className="my-6">
            <SupportSection
              donation={b.donation}
              link={upiLink(b.donation)}
              qr={qrCode(upiLink(b.donation))}
              title="Support SpinDestiny"
            />
          </div>
          <h2>Payments made by mistake</h2>
          <p>
            The site can&apos;t see or confirm UPI payments and keeps no record of them. If you sent
            a payment by mistake, email{" "}
            {b.supportEmail ? (
              <a href={`mailto:${b.supportEmail}`}>{b.supportEmail}</a>
            ) : (
              <OperatorFact value={null} />
            )}{" "}
            with the UPI transaction reference and we&apos;ll look into it. Your UPI app or bank can
            also help with payment disputes.
          </p>
        </>
      ) : (
        <p>The site doesn&apos;t accept contributions at the moment.</p>
      )}
      <p>
        Questions: see the <Link href="/contact">contact page</Link>.
      </p>
    </DocumentPage>
  );
}
