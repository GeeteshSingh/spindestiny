import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { analyticsConfig } from "@/lib/analytics/config";
import { optionalCategories } from "@/lib/consent";
import { COOKIE_INVENTORY } from "@/lib/legal/cookie-inventory";
import { loadBusiness } from "@/lib/server/business";

export const metadata: Metadata = {
  title: "Cookie policy",
  description: "Every cookie and browser storage item SpinDestiny uses, and why.",
};

export default function CookiePolicyPage() {
  const b = loadBusiness();
  const ads = optionalCategories().includes("advertising");
  const analytics = analyticsConfig().enabled;
  return (
    <DocumentPage
      title="Cookie policy"
      policy
      legalReviewCompleted={b.legalReviewCompleted}
      effectiveDate={b.policyEffectiveDate}
      lead="A complete list of what the site stores in your browser, and why."
    >
      <p>
        Browsing SpinDestiny sets no cookies. A cookie is set only when you start a character, sign
        in as a moderator, or make a choice about optional cookies.
      </p>

      <h2>Inventory</h2>
      <ScrollRegion label="Cookie and storage inventory">
        <table className="w-full min-w-[44rem] text-left text-sm" data-testid="cookie-inventory">
          <thead className="text-ink-muted">
            <tr>
              <th scope="col" className="py-2 pr-3">
                Name
              </th>
              <th scope="col" className="py-2 pr-3">
                Type
              </th>
              <th scope="col" className="py-2 pr-3">
                Purpose
              </th>
              <th scope="col" className="py-2 pr-3">
                Provider
              </th>
              <th scope="col" className="py-2 pr-3">
                Duration
              </th>
              <th scope="col" className="py-2">
                Category
              </th>
            </tr>
          </thead>
          <tbody className="text-ink">
            {COOKIE_INVENTORY.map((r) => (
              <tr key={r.name} className="border-t border-line align-top">
                <td className="py-2 pr-3">
                  <code>{r.name}</code>
                </td>
                <td className="py-2 pr-3">{r.kind}</td>
                <td className="py-2 pr-3">{r.purpose}</td>
                <td className="py-2 pr-3">{r.provider}</td>
                <td className="py-2 pr-3">{r.duration}</td>
                <td className="py-2">{r.classification}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollRegion>

      <h2>Optional cookies</h2>
      {ads ? (
        <p>
          <strong>Advertising</strong> cookies are set by our advertising partner only after you
          accept them in the banner or on the <Link href="/privacy-choices">privacy choices</Link>{" "}
          page. Until then no ad script is loaded. You can withdraw at any time on the same page.
        </p>
      ) : (
        <p>
          None.{" "}
          {analytics
            ? "SpinDestiny loads no advertising or social media scripts and its own page counting uses no cookies,"
            : "SpinDestiny loads no analytics, advertising or social media scripts,"}{" "}
          so there is no consent banner. If optional cookies are ever added they will be listed here
          first, stay off until you accept them, and you&apos;ll be able to change your mind on the{" "}
          <Link href="/privacy-choices">privacy choices</Link> page.
        </p>
      )}

      <h2>Other technologies</h2>
      <p>
        Fonts are served from our own domain. No third-party embeds, pixels or fingerprinting are
        used.
      </p>
      {analytics ? (
        <p data-testid="analytics-disclosure">
          Page views are counted by SpinDestiny itself, in daily totals, without cookies or any
          other storage on your device and without an identifier. See the privacy policy for exactly
          what is counted. Do Not Track and Global Privacy Control are respected.
        </p>
      ) : null}
    </DocumentPage>
  );
}
