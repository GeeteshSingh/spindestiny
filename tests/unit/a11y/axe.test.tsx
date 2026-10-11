import { act, render } from "@testing-library/react";
import axe from "axe-core";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/components/admin/admin-actions";
import { ConsentBanner, ConsentPreferences } from "@/components/legal/consent";
import { ContactForm } from "@/components/legal/contact-form";
import { SupportSection } from "@/components/legal/support-section";
import { qrCode } from "@/lib/server/upi-qr";
import { AntiheroChoice } from "@/components/spin/antihero-choice";
import { wheelPresentation } from "@/components/spin/presentation";
import { SpinExperience } from "@/components/spin/spin-experience";

/**
 * Automated accessibility checks in jsdom (Phase 8). jsdom has no layout, so colour
 * contrast and some visual rules can't be evaluated here; those stay manual (and the
 * Playwright axe suite covers them in a real browser when authorised).
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => vi.unstubAllEnvs());

async function scan(element: ReactElement) {
  const { container } = render(<main>{element}</main>);
  await act(async () => {});
  const results = await axe.run(container, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    rules: { "color-contrast": { enabled: false } },
  });
  return results.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`
  );
}

async function page(path: string) {
  for (const key of ["OPERATOR_NAME", "SUPPORT_EMAIL", "UPI_ID", "SMTP_HOST"]) vi.stubEnv(key, "");
  const mod = (await import(/* @vite-ignore */ `@/app/${path}/page`)) as {
    default: () => ReactElement;
  };
  return mod.default();
}

describe("axe (WCAG 2.0–2.2 A/AA, jsdom)", () => {
  it.each([
    "privacy-policy",
    "terms",
    "cookie-policy",
    "refund-policy",
    "contact",
    "about",
    "accessibility",
    "privacy-choices",
    "how-it-works",
  ])("%s has no violations", async (path) => {
    expect(await scan(await page(path))).toEqual([]);
  });

  it.each([
    [
      "spin start",
      <SpinExperience key="s" wheels={wheelPresentation()} hasSessionCookie={false} />,
    ],
    ["Antihero choice", <AntiheroChoice key="a" onChoose={() => {}} busy={false} />],
    ["contact form", <ContactForm key="c" />],
    ["admin sign-in", <LoginForm key="l" />],
    ["consent banner", <ConsentBanner key="b" categories={["advertising"]} />],
    ["consent preferences", <ConsentPreferences key="p" categories={["advertising"]} />],
    [
      "support section",
      <SupportSection
        key="u"
        donation={{ upiId: "op@okbank", recipient: "Op" }}
        link="upi://pay?pa=op@okbank&cu=INR"
        qr={qrCode("upi://pay?pa=op@okbank&cu=INR")}
      />,
    ],
  ])("%s has no violations", async (_label, element) => {
    expect(await scan(element)).toEqual([]);
  });
});
