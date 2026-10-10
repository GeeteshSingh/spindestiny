import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPage } from "@/components/layout/document-page";

export const metadata: Metadata = {
  title: "Accessibility",
  description:
    "SpinDestiny's accessibility goals, what has been tested, and how to report a barrier.",
};

export default function AccessibilityPage() {
  return (
    <DocumentPage
      title="Accessibility statement"
      lead="SpinDestiny should be playable by everyone, including with a keyboard, a screen reader or reduced motion."
    >
      <h2>Our target</h2>
      <p>
        We are building towards the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA.
        This is an engineering goal. The site has not been independently audited or certified.
      </p>

      <h2>What we do today</h2>
      <ul>
        <li>
          Every page can be navigated with a keyboard, with a visible focus outline and a skip link.
        </li>
        <li>
          Text and controls are designed to meet AA colour-contrast ratios against the dark
          background.
        </li>
        <li>If your device asks for reduced motion, decorative animation is turned off.</li>
        <li>
          Decorative artwork is hidden from screen readers; information is never shown by colour
          alone.
        </li>
        <li>
          Layouts are tested at widths from 320 to 1440 pixels and reflow when text is enlarged.
        </li>
        <li>Automated accessibility checks run against every page.</li>
      </ul>

      <h2>Known limitations</h2>
      <p>
        One button starts the whole reveal, and everything works with a keyboard. Each result and
        its comment are announced to screen readers. The automatic sequence can be paused at any
        time, and &ldquo;Skip to the end&rdquo; shows every remaining result at once. Sound is
        optional and can be turned off. With reduced motion turned on, results appear without the
        spinning animation. The automated reveal has not yet been checked with a full screen-reader
        review.
      </p>

      <h2>Reporting a barrier</h2>
      <p>
        Tell us about anything that makes the site hard to use on the{" "}
        <Link href="/contact">contact page</Link> (topic &ldquo;Accessibility barrier&rdquo;). We
        aim for WCAG 2.2 level AA; the site has not been certified by a third party.
      </p>
    </DocumentPage>
  );
}
