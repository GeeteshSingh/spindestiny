import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, IM_Fell_English } from "next/font/google";
import { AnalyticsBeacon } from "@/components/analytics/analytics-beacon";
import { SiteFooter } from "@/components/layout/site-footer";
import { ConsentBanner } from "@/components/legal/consent";
import { optionalCategories } from "@/lib/consent";
import { SiteHeader } from "@/components/layout/site-header";
import { siteConfig } from "@/config/site";
import { analyticsConfig } from "@/lib/analytics/config";
import "./globals.css";

const fell = IM_Fell_English({
  variable: "--font-fell",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
});

const atkinson = Atkinson_Hyperlegible({
  variable: "--font-atkinson",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: `${siteConfig.name}: spin the wheels, meet your character`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  authors: [{ name: siteConfig.operator.name, url: siteConfig.operator.githubUrl }],
  creator: siteConfig.operator.name,
  openGraph: {
    siteName: siteConfig.name,
    type: "website",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#0c0b09",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${fell.variable} ${atkinson.variable}`}
      // Lets Next.js turn off the smooth scrolling (globals.css) during route changes.
      data-scroll-behavior="smooth"
    >
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#main"
          className="sr-only z-50 rounded-control bg-hero px-4 py-3 font-bold text-night-deep focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <SiteFooter />
        <ConsentBanner categories={optionalCategories()} />
        {analyticsConfig().enabled ? <AnalyticsBeacon /> : null}
      </body>
    </html>
  );
}
