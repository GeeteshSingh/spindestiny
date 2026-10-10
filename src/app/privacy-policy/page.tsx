import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { OperatorFact } from "@/components/legal/operator-fact";
import { analyticsConfig } from "@/lib/analytics/config";
import { optionalCategories } from "@/lib/consent";
import { loadMailConfig } from "@/lib/contact/service";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What data SpinDestiny collects, why, how long it is kept, and your rights.",
};

export default function PrivacyPolicyPage() {
  const b = loadBusiness();
  const contactForm = loadMailConfig() !== null;
  const ads = optionalCategories().includes("advertising");
  const analytics = analyticsConfig().enabled;
  return (
    <DocumentPage
      title="Privacy policy"
      draft
      effectiveDate={b.policyEffectiveDate}
      lead="What we collect, why we collect it, how long we keep it, and your choices."
    >
      <h2>Who is responsible</h2>
      <p>
        SpinDestiny is operated by <OperatorFact value={b.operatorName} />, address{" "}
        <OperatorFact value={b.operatorAddress} />. Contact: <OperatorFact value={b.supportEmail} />
        .
      </p>

      <h2>What we collect and why</h2>
      <p>
        SpinDestiny has no visitor accounts. It never asks for your name or phone number to play.
      </p>
      <ul>
        <li>
          <strong>Your character.</strong> When you start, our server decides and stores your whole
          character (a generated name, alignment, stats, traits, score and rarity) and, for an
          antihero, the path you choose. None of it identifies you. Purpose: running the game and
          showing completed characters publicly.
        </li>
        <li>
          <strong>Session cookie</strong> (<code>sd_session</code>), so you can resume an unfinished
          character for up to 7 days. We store only a one-way hash of it. See the{" "}
          <Link href="/cookie-policy">cookie policy</Link>.
        </li>
        <li>
          <strong>Your IP address, briefly, to limit abuse.</strong> We count requests (starting
          characters, reports, messages, consent choices) per address using a keyed hash, never the
          address itself, for at most an hour. It isn&apos;t stored in our database.
        </li>
        <li>
          <strong>Reports.</strong> &ldquo;Report this character&rdquo; stores the character and the
          reason you chose, not who you are.
        </li>
        <li>
          <strong>Your sound setting</strong> stays in your browser&apos;s local storage and is
          never sent to us.
        </li>
        <li>
          <strong>Consent choices.</strong> If optional cookies are ever offered, we record your
          choice, the policy version and the time, with a random reference, and no other details.
        </li>
        {contactForm ? (
          <li>
            <strong>Contact form.</strong> Your email address, optional name, topic and message are
            emailed to us so we can reply. They are not stored in our database; they remain in our
            mailbox as long as needed to handle your request.
          </li>
        ) : null}
        <li>
          <strong>Moderators</strong> who sign in to the admin area have an email address, a
          password hash and session records, and their actions are logged for accountability.
        </li>
      </ul>

      <h2>How long we keep it</h2>
      <ul>
        <li>
          Unfinished characters can be resumed for 7 days, then expire, and are deleted 30 days
          later.
        </li>
        <li>
          Completed characters are kept and are public (character page and leaderboards) unless
          removed by moderation. They contain no personal information.
        </li>
        <li>Rate-limit counters: at most one hour.</li>
        <li>Reports and consent records: kept as records of moderation and of your choices.</li>
      </ul>

      <h2>Who processes data for us</h2>
      <p>
        Service providers process data on our behalf: the hosting provider (which may keep technical
        request logs such as IP address, browser type and the page requested), the database provider
        {contactForm ? ", the email provider that delivers contact messages" : ""}
        {ads ? ", and the advertising partner, only if you accept advertising cookies" : ""}. They
        may process data outside your country. We don&apos;t sell personal data.
      </p>

      <h2>Advertising and analytics</h2>
      <p>
        {ads
          ? "Ads and their cookies load only after you accept them; you can withdraw at any time on the privacy choices page."
          : analytics
            ? "SpinDestiny loads no advertising scripts and sets no tracking cookies."
            : "SpinDestiny currently loads no advertising or analytics scripts and sets no tracking cookies."}{" "}
        <Link href="/privacy-choices">Privacy choices</Link>.
      </p>
      {analytics ? (
        <p data-testid="analytics-disclosure">
          To understand how people find and use the site, we count page views in daily totals: the
          page, the referring website (its domain only), campaign tags in the link (utm_source,
          utm_medium, utm_campaign), the device type (mobile, tablet or desktop) and the country our
          hosting provider derives from your connection. We don&apos;t use cookies or any other
          storage on your device for this, we don&apos;t store your IP address or browser details,
          and we don&apos;t create an identifier for you, so visits can&apos;t be linked together or
          to you. When you start a character, the same referring site or campaign and country are
          saved with that game session. Daily totals and that session information are deleted after
          about 13 months. If your browser sends Do Not Track or Global Privacy Control, nothing is
          counted. This is done by us, not by an analytics company.
        </p>
      ) : null}

      <h2>Security</h2>
      <p>
        Session and admin cookies are HttpOnly and Secure; only hashes of their tokens are stored.
        Passwords are hashed. Requests are rate limited. No method is perfectly secure, and we will
        notify affected people and authorities where the law requires.
      </p>

      <h2>Your rights and how to use them</h2>
      <p>
        Depending on where you live, you may ask to access, correct or delete personal data we hold
        about you, withdraw consent, or nominate someone to act for you. Because characters
        don&apos;t identify anyone, we may need details from you (such as a character link) to find
        what you mean. Contact <OperatorFact value={b.supportEmail} />
        {contactForm ? (
          <>
            {" "}
            or use the <Link href="/contact">contact form</Link>
          </>
        ) : null}
        .
      </p>

      <h2>Grievances</h2>
      <p>
        Grievance officer: <OperatorFact value={b.grievanceOfficer} />, email{" "}
        <OperatorFact value={b.grievanceEmail} />. If you are not satisfied with our answer, you may
        complain to the data protection authority where you live.
      </p>

      <h2>Children</h2>
      <p>
        SpinDestiny is a fictional game without accounts and doesn&apos;t knowingly collect personal
        data from children. Age requirements are set out in the <Link href="/terms">terms</Link>.
      </p>

      <h2>Changes</h2>
      <p>
        We will update this page when what we collect changes, show the effective date, and ask for
        consent again where needed. Governing law: <OperatorFact value={b.governingLaw} />.
      </p>
    </DocumentPage>
  );
}
