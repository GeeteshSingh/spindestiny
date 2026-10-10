import type { Metadata } from "next";
import { DocumentPage } from "@/components/layout/document-page";

export const metadata: Metadata = {
  title: "Cookie policy",
  description: "Which cookies and similar technologies SpinDestiny uses.",
};

export default function CookiePolicyPage() {
  return (
    <DocumentPage
      title="Cookie policy"
      draft
      lead="An honest list of what the site stores in your browser."
    >
      <h2>Cookies in use today</h2>
      <p>
        SpinDestiny uses <strong>one cookie</strong>, and only after you press &ldquo;Start a new
        character&rdquo;. Browsing the site without starting a character sets no cookies.
      </p>
      <h3>
        <code>sd_session</code>
      </h3>
      <ul>
        <li>
          <strong>Purpose:</strong> lets you come back to a character you haven&apos;t finished, and
          stops the same start request from creating two characters.
        </li>
        <li>
          <strong>Set by:</strong> SpinDestiny itself (first-party). It is not shared with anyone.
        </li>
        <li>
          <strong>Lifetime:</strong> 7 days from when you start a character. After that the
          unfinished character can no longer be resumed.
        </li>
        <li>
          <strong>What it contains:</strong> a random value. It doesn&apos;t contain your name,
          email address or any other personal details. Our database stores only a one-way hash of
          it.
        </li>
        <li>
          <strong>Protections:</strong> <code>HttpOnly</code> (scripts on the page can&apos;t read
          it), <code>SameSite=Lax</code> (not sent with requests started by other sites), and{" "}
          <code>Secure</code> on the live site (sent over HTTPS only).
        </li>
      </ul>
      <p>
        If you delete this cookie, an unfinished character can&apos;t be resumed. Characters you
        have already completed are not affected.
      </p>

      <h2>Other storage and scripts</h2>
      <p>
        SpinDestiny doesn&apos;t use local storage or session storage, and loads no analytics,
        advertising or social media scripts. Fonts are served from our own domain, not from a third
        party.
      </p>

      <h2>When this changes</h2>
      <p>
        Any new cookie will be listed here with its purpose and duration before it&apos;s used. If
        advertising or analytics are ever added, they will stay off until you choose to allow them,
        and you&apos;ll be able to change that choice at any time.
      </p>
    </DocumentPage>
  );
}
