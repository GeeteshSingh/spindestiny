import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdSlot } from "@/components/ads/ad-slot";
import { loadAdConfig, type AdConfig } from "@/lib/ads/config";
import { CONSENT_COOKIE, serializeConsent } from "@/lib/consent";

const ID = "6f1c2a1e-1111-4222-8333-444455556666";
const config: AdConfig = {
  scriptUrl: "https://ads.example.invalid/loader.js",
  client: "pub-example-0001",
  slot: "1234567890",
};
const setConsent = (advertising: boolean | null) => {
  document.cookie =
    advertising === null
      ? `${CONSENT_COOKIE}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
      : `${CONSENT_COOKIE}=${serializeConsent({ advertising }, ID)}; path=/`;
};
const adScripts = () =>
  [...document.querySelectorAll("script")].filter((s) => s.src.includes("ads.example.invalid"));

beforeEach(() => setConsent(null));
afterEach(() => {
  vi.useRealTimers();
  document.querySelectorAll("script").forEach((s) => s.remove());
});

describe("ad configuration (disabled by default, nothing invented)", () => {
  it.each([
    [{}, "unset"],
    [
      {
        NEXT_PUBLIC_ADS_ENABLED: "false",
        NEXT_PUBLIC_AD_SCRIPT_URL: config.scriptUrl,
        NEXT_PUBLIC_AD_CLIENT: config.client,
        NEXT_PUBLIC_AD_SLOT_ID: config.slot,
      },
      "disabled",
    ],
    [{ NEXT_PUBLIC_ADS_ENABLED: "true" }, "enabled but no ids"],
    [
      {
        NEXT_PUBLIC_ADS_ENABLED: "true",
        NEXT_PUBLIC_AD_SCRIPT_URL: "http://ads.example.invalid/x.js",
        NEXT_PUBLIC_AD_CLIENT: config.client,
        NEXT_PUBLIC_AD_SLOT_ID: config.slot,
      },
      "http script",
    ],
    [
      {
        NEXT_PUBLIC_ADS_ENABLED: "true",
        NEXT_PUBLIC_AD_SCRIPT_URL: config.scriptUrl,
        NEXT_PUBLIC_AD_CLIENT: "<x>",
        NEXT_PUBLIC_AD_SLOT_ID: config.slot,
      },
      "bad client id",
    ],
  ])("returns null when %j (%s)", (env, label) => {
    expect(loadAdConfig(env), label).toBeNull();
  });

  it("accepts a complete https configuration", () => {
    expect(
      loadAdConfig({
        NEXT_PUBLIC_ADS_ENABLED: "true",
        NEXT_PUBLIC_AD_SCRIPT_URL: config.scriptUrl,
        NEXT_PUBLIC_AD_CLIENT: config.client,
        NEXT_PUBLIC_AD_SLOT_ID: config.slot,
      })
    ).toEqual(config);
  });

  it("the default configuration in this environment is off", () => {
    expect(loadAdConfig()).toBeNull();
  });
});

describe("AdSlot", () => {
  it("renders nothing and loads no script when ads are disabled", async () => {
    setConsent(true);
    const { container } = render(<AdSlot config={null} />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
    expect(adScripts()).toEqual([]);
  });

  it.each([
    ["no choice yet", null],
    ["rejected", false],
  ])("renders nothing and loads no script when consent is %s", async (_label, consent) => {
    setConsent(consent);
    render(<AdSlot config={config} />);
    await act(async () => {});
    expect(screen.queryByTestId("ad-slot")).toBeNull();
    expect(adScripts()).toEqual([]);
  });

  it("with consent: a clearly labelled slot with reserved space and the configured tag", async () => {
    setConsent(true);
    render(<AdSlot config={config} />);
    await act(async () => {});
    const slot = screen.getByTestId("ad-slot");
    expect(slot).toHaveAttribute("aria-label", "Advertisement");
    expect(slot).toHaveTextContent("Advertisement");
    expect(slot.className).toContain("min-h-[250px]");
    const ins = slot.querySelector("ins")!;
    expect(ins.getAttribute("data-ad-client")).toBe(config.client);
    expect(ins.getAttribute("data-ad-slot")).toBe(config.slot);
  });

  it("collapses (once, no retries) when the ad doesn't load in time", async () => {
    vi.useFakeTimers();
    setConsent(true);
    render(<AdSlot config={config} />);
    await act(async () => {});
    expect(screen.getByTestId("ad-slot")).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.queryByTestId("ad-slot")).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.queryByTestId("ad-slot")).toBeNull();
  });
});
