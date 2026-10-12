import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { OperatorFact } from "@/components/legal/operator-fact";
import { siteConfig } from "@/config/site";
import { analyticsConfig } from "@/lib/analytics/config";
import { optionalCategories } from "@/lib/consent";
import { loadMailConfig } from "@/lib/contact/service";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "What SpinDestiny stores, why, how long it keeps it, and how to ask about your data.",
};

export default function PrivacyPolicyPage() {
  const b = loadBusiness();
  const contactForm = loadMailConfig() !== null;
  const ads = optionalCategories().includes("advertising");
  const analytics = analyticsConfig().enabled;
  const contact = b.supportEmail ? (
    <a href={`mailto:${b.supportEmail}`}>{b.supportEmail}</a>
  ) : (
    <OperatorFact value={null} />
  );
  return (
    <DocumentPage
      title="Privacy policy"
      policy
      effectiveDate={b.policyEffectiveDate}
      legalReviewCompleted={b.legalReviewCompleted}
      lead="Short version: we store your fictional character, not you. Here's the long version."
    >
      <h2>Who is responsible</h2>
      <p>
        SpinDestiny is run by <OperatorFact value={b.operatorName} /> (
        <OperatorFact value={b.operatorAddress} />
        ). For anything about your data, contact {contact}.
      </p>

      <h2>What we store and why</h2>
      <p>
        There are no accounts, and you don&apos;t need to give us your real name, phone number or
        email address to play; the only thing you type in is a display name of your choice. We do
        process a small amount of data, in three groups.
      </p>
      <h3>To run the game</h3>
      <ul>
        <li>
          <strong>Your character.</strong> When you press spin, our server decides and stores the
          whole character: a generated name, alignment, stats, traits, score and rarity, plus the
          Save or Destroy choice for an antihero. It also keeps a step-by-step record of each reveal
          so results can be checked and replayed exactly. Apart from the display name below, the
          character contains no details about you.
        </li>
        <li>
          <strong>A session cookie</strong> (<code>sd_session</code>) lets you resume an unfinished
          character for up to 7 days. It holds a random value that links your browser to that game
          session; our database keeps only a one-way hash of it. Details are in the{" "}
          <Link href="/cookie-policy">cookie policy</Link>.
        </li>
        <li>
          <strong>Your display name.</strong> You choose it before your first spin. It is stored
          with each character you make and shown publicly with it, on the character&apos;s page and
          the leaderboards, for as long as the character is public. Choose a nickname rather than
          your real name. Your browser also remembers the last name you used in local storage, so
          you don&apos;t have to type it again; you can clear it at any time.
        </li>
        <li>
          <strong>Reports.</strong> &ldquo;Report this character&rdquo; stores the character and the
          reason you picked, not who you are.
        </li>
        <li>
          <strong>Your sound setting</strong> stays in your browser&apos;s local storage and never
          reaches us.
        </li>
      </ul>
      <h3>For security and hosting</h3>
      <ul>
        <li>
          <strong>Your IP address, to stop abuse.</strong> We count requests (starting characters,
          reports, messages, sign-in attempts) per address using a keyed hash rather than the
          address itself, for no more than an hour. It isn&apos;t written to our database.
        </li>
        <li>
          <strong>Hosting logs.</strong> Our hosting provider records technical details of requests,
          such as IP address, browser type and the page requested, to run and protect the service.
        </li>
        <li>
          <strong>Moderators</strong> who sign in to the admin area have an email address, a
          password hash and session records, and what they do is logged for accountability.
        </li>
      </ul>
      {ads || contactForm ? (
        <>
          <h3>Only if you choose</h3>
          <ul>
            {ads ? (
              <li>
                <strong>Consent choices.</strong> We record your choice about optional cookies, the
                policy version and the time, with a random reference and nothing else.
              </li>
            ) : null}
            {contactForm ? (
              <li>
                <strong>Contact form.</strong> Your email address, optional name, topic and message
                are emailed to us so we can reply. They aren&apos;t stored in our database; they
                stay in our mailbox for as long as we need them to handle your request.
              </li>
            ) : null}
          </ul>
        </>
      ) : null}
      {b.donation ? (
        <p>
          <strong>Voluntary UPI payments</strong> happen entirely in your UPI app, not on this site,
          and the site records nothing about them. As with any UPI payment, the recipient&apos;s
          bank shows the payment details to the recipient (usually the payer&apos;s name or UPI ID,
          the amount and a reference). We use those only to handle questions about a payment.
        </p>
      ) : null}
      {!contactForm ? (
        <p>
          If you email us, we receive your email address and whatever you write, and keep it in our
          mailbox for as long as we need it to handle your message.
        </p>
      ) : null}

      <h2>How long we keep it</h2>
      <ul>
        <li>
          Unfinished characters can be resumed for 7 days.{" "}
          {b.cleanupScheduled
            ? "After that they expire, and a daily clean-up deletes them 30 days later, together with their session record."
            : "After that they expire. They are meant to be deleted 30 days later by a daily clean-up, which isn't switched on yet; until it is, expired ones remain stored."}
        </li>
        <li>
          Finished characters are kept, and stay public on their page and the leaderboards unless a
          moderator removes them, together with the display name you chose for them. To have a
          display name removed, contact us with a link to the character.
        </li>
        <li>Rate-limit counters: an hour at most.</li>
        <li>
          Reports and the moderators&apos; activity log are kept as a record of moderation; there is
          no automatic deletion for them yet.
        </li>
      </ul>

      <h2>Who processes data for us</h2>
      <p>
        Our hosting provider (Vercel) runs the site and keeps the hosting logs described above. Our
        database provider (Neon) stores the game and moderation data
        {contactForm ? "; an email provider delivers contact messages" : ""}
        {ads ? "; and an advertising partner, only if you accept advertising cookies" : ""}. These
        providers may process data outside India. We don&apos;t sell personal data.
      </p>

      <h2>Advertising and analytics</h2>
      <p>
        {ads
          ? "Ads and their cookies load only after you accept them, and you can withdraw on the privacy choices page."
          : "SpinDestiny shows no ads, loads no third-party tracking scripts and sets no tracking cookies."}{" "}
        {ads ? <Link href="/privacy-choices">Privacy choices</Link> : null}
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
        Session and moderator cookies are HttpOnly and sent only over HTTPS on the live site; we
        store hashes of their values, not the values. Moderator passwords are hashed, and requests
        are rate limited. No system is perfectly secure. Because we usually have no way to contact
        visitors, if a breach affects personal data we&apos;ll notify the authorities where the law
        requires it and post a notice on this site.
      </p>

      <h2>Your data, your requests</h2>
      <p>
        You can ask what we hold about you, ask us to correct it or remove it, or raise a concern.
        Because there are no accounts, the quickest way is to email {contact}
        {contactForm ? (
          <>
            {" "}
            or use the <Link href="/contact">contact form</Link>
          </>
        ) : null}{" "}
        with a link to the character you mean. We can take a character off its public page and the
        leaderboards straight away; deleting it completely is done by hand. More on the{" "}
        <Link href="/account">your data</Link> page.
      </p>

      <h2>Grievances</h2>
      <p>
        {b.grievanceOfficer ? (
          <>
            Grievance officer: {b.grievanceOfficer}
            {b.grievanceEmail ? (
              <>
                , <a href={`mailto:${b.grievanceEmail}`}>{b.grievanceEmail}</a>
              </>
            ) : null}
            .
          </>
        ) : (
          <>Send any complaint about how we handle data to {contact}.</>
        )}{" "}
        If you aren&apos;t satisfied with our answer, you may take it to the data protection
        authority where you live.
      </p>

      <h2>Children</h2>
      <p>
        SpinDestiny is intended for people aged {siteConfig.minimumAge} and over (see the{" "}
        <Link href="/terms">terms</Link>). We don&apos;t verify ages and have no accounts or
        parental-consent process. If you&apos;re a parent or guardian and are concerned about data
        relating to your child, contact {contact} and we&apos;ll help.
      </p>

      <h2>Changes</h2>
      <p>
        When what we store changes, we&apos;ll update this page and its effective date first, and
        ask for consent again where needed. Governing law: <OperatorFact value={b.governingLaw} />.
      </p>
    </DocumentPage>
  );
}
