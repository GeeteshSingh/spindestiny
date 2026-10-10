import { act, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsView } from "@/components/admin/analytics-view";
import {
  attributionHeader,
  initAnalytics,
  resetAnalyticsForTests,
  trackPageView,
  trackShare,
} from "@/lib/client/analytics";
import type { AnalyticsReport } from "@/lib/analytics/report";

const beacons: unknown[] = [];

beforeEach(() => {
  resetAnalyticsForTests();
  beacons.length = 0;
  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    value: (_url: string, data: Blob) => {
      beacons.push(data);
      return true;
    },
  });
});
afterEach(() => vi.unstubAllEnvs());

const payloads = async () =>
  Promise.all(beacons.map(async (b) => JSON.parse(await (b as Blob).text())));

describe("browser analytics (ADR-035)", () => {
  it("does nothing until enabled", async () => {
    trackPageView("/");
    trackShare("copied");
    expect(beacons).toHaveLength(0);
    expect(attributionHeader("spindestiny.example")).toBeNull();
  });

  it("marks only the first page of a page load as a visit, with its referrer and UTM tags", async () => {
    initAnalytics(
      { search: "?utm_source=IG&utm_campaign=launch&other=x" },
      "https://www.instagram.com/p/1"
    );
    trackPageView("/spin");
    trackPageView("/leaderboards");
    trackPageView("/admin/analytics");
    expect(await payloads()).toEqual([
      {
        type: "pageview",
        path: "/spin",
        entry: true,
        referrer: "https://www.instagram.com/p/1",
        utm: { source: "IG", campaign: "launch" },
      },
      { type: "pageview", path: "/leaderboards", entry: false },
    ]);
    expect(attributionHeader("spindestiny.example")).toBe(
      "source=IG&medium=referral&campaign=launch"
    );
  });

  it("attributes direct and internal arrivals as direct", () => {
    initAnalytics({ search: "" }, "https://spindestiny.example/");
    expect(attributionHeader("spindestiny.example")).toBe("source=%28direct%29&medium=%28none%29");
  });

  it("counts shares", async () => {
    initAnalytics({ search: "" }, "");
    trackShare("shared");
    expect(await payloads()).toEqual([{ type: "share", method: "shared" }]);
  });

  it("writes nothing to cookies or browser storage", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const before = document.cookie;
    initAnalytics({ search: "?utm_source=x" }, "https://example.com/");
    trackPageView("/");
    attributionHeader("spindestiny.example");
    expect(setItem).not.toHaveBeenCalled();
    expect(document.cookie).toBe(before);
    setItem.mockRestore();
  });

  it("never throws when the beacon API fails", () => {
    Object.defineProperty(navigator, "sendBeacon", {
      configurable: true,
      value: () => {
        throw new Error("blocked");
      },
    });
    initAnalytics({ search: "" }, "");
    expect(() => trackPageView("/")).not.toThrow();
  });
});

const report: AnalyticsReport = {
  enabled: true,
  countryAvailable: false,
  days: 30,
  from: "2026-09-12",
  to: "2026-10-11",
  totals: {
    views: 120,
    visits: 40,
    spinStarts: 20,
    completions: 15,
    shares: 5,
    characterPageViews: 30,
    characterPageVisits: 9,
  },
  series: [
    { day: "2026-10-11", views: 120, visits: 40, spinStarts: 20, completions: 15, shares: 5 },
  ],
  countries: [{ key: "unknown", views: 120, entries: 40 }],
  referrers: [
    { key: "instagram.com", views: 25, entries: 25 },
    { key: "(direct)", views: 15, entries: 15 },
  ],
  landings: [{ key: "/", views: 30, entries: 30 }],
  pages: [{ key: "/spin", views: 60, entries: 10 }],
  devices: [{ key: "mobile", views: 90, entries: 30 }],
  utmSources: [],
  utmMediums: [],
  utmCampaigns: [],
  channels: [{ source: "instagram.com", visits: 25, spinStarts: 14, completions: 11 }],
  notes: [
    "Country isn't available on this host (no trusted platform header), so visits count as “unknown”.",
  ],
};

describe("analytics page", () => {
  it("shows totals, funnel, channels and an explicit note when country is unavailable", () => {
    render(<AnalyticsView report={report} />);
    expect(screen.getByTestId("analytics-totals")).toHaveTextContent("Visits (estimate)40");
    expect(screen.getByTestId("funnel")).toHaveTextContent(
      "Characters completed15(75% of previous step)"
    );
    expect(screen.getByTestId("channels")).toHaveTextContent("instagram.com251411");
    expect(screen.getByTestId("referrers")).toHaveTextContent("Direct or unknown");
    expect(screen.getByTestId("countries")).toHaveTextContent("Unknown");
    expect(screen.getByTestId("analytics-notes")).toHaveTextContent("Country isn't available");
    expect(screen.getByRole("link", { name: "Last 30 days" }).getAttribute("aria-current")).toBe(
      "page"
    );
  });

  it("has no automatically detectable accessibility violations", async () => {
    const { container } = render(
      <main>
        <AnalyticsView report={report} />
      </main>
    );
    await act(async () => {});
    const results = await axe.run(container, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});

describe("policy disclosure", () => {
  it("appears only when analytics is enabled", async () => {
    for (const enabled of [false, true]) {
      vi.stubEnv("ANALYTICS_ENABLED", enabled ? "true" : "");
      for (const page of ["privacy-policy", "cookie-policy"]) {
        const mod = (await import(/* @vite-ignore */ `@/app/${page}/page`)) as {
          default: () => React.ReactElement;
        };
        const { unmount } = render(mod.default());
        expect(screen.queryByTestId("analytics-disclosure") !== null, `${page} ${enabled}`).toBe(
          enabled
        );
        unmount();
      }
    }
  });
});
