import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ConsentBanner,
  ConsentGate,
  ConsentPreferences,
  saveConsent,
} from "@/components/legal/consent";
import {
  CONSENT_COOKIE,
  allows,
  optionalCategories,
  parseConsent,
  serializeConsent,
} from "@/lib/consent";

const ID = "6f1c2a1e-1111-4222-8333-444455556666";
const setCookie = (value: string | null) => {
  document.cookie = value
    ? `${CONSENT_COOKIE}=${value}; path=/`
    : `${CONSENT_COOKIE}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
};

beforeEach(() => setCookie(null));
afterEach(() => vi.unstubAllGlobals());

describe("consent cookie", () => {
  it("round-trips and rejects malformed or outdated values", () => {
    expect(parseConsent(serializeConsent({ advertising: true }, ID))).toEqual({
      advertising: true,
    });
    expect(parseConsent(serializeConsent({ advertising: false }, ID))).toEqual({
      advertising: false,
    });
    for (const bad of [null, "", "v1.ads1", "v0.ads1." + ID, "v1.ads2." + ID, "v99.ads1." + ID])
      expect(parseConsent(bad)).toBeNull();
  });

  it("non-essential means no until explicitly granted", () => {
    expect(allows(null, "advertising")).toBe(false);
    expect(allows({ advertising: false }, "advertising")).toBe(false);
    expect(allows({ advertising: true }, "advertising")).toBe(true);
  });

  it("offers advertising only when ads are enabled", () => {
    expect(optionalCategories({ adsEnabled: undefined })).toEqual([]);
    expect(optionalCategories({ adsEnabled: "false" })).toEqual([]);
    expect(optionalCategories({ adsEnabled: "true" })).toEqual(["advertising"]);
  });
});

const script = <script async data-testid="ad-script" src="https://ads.example.invalid/ad.js" />;

describe("ConsentGate: non-essential scripts", () => {
  it.each([
    ["no choice yet", null],
    ["rejected", serializeConsent({ advertising: false }, ID)],
    ["outdated policy version", "v0.ads1." + ID],
  ])("renders nothing when %s", async (_label, cookie) => {
    setCookie(cookie);
    render(<ConsentGate category="advertising">{script}</ConsentGate>);
    await act(async () => {});
    expect(document.querySelector("script[data-testid=ad-script]")).toBeNull();
  });

  it("renders only after advertising is accepted, and removes the slot after withdrawal", async () => {
    setCookie(serializeConsent({ advertising: true }, ID));
    render(
      <ConsentGate category="advertising">
        <div data-testid="ad-slot">ad</div>
      </ConsentGate>
    );
    await act(async () => {});
    expect(screen.getByTestId("ad-slot")).toBeInTheDocument();
    setCookie(serializeConsent({ advertising: false }, ID));
    await act(async () => {
      window.dispatchEvent(new Event("sd-consent-change"));
    });
    expect(screen.queryByTestId("ad-slot")).toBeNull();
  });

  it("withdrawing a granted category reloads the page (already-run scripts can't be unloaded)", async () => {
    setCookie(serializeConsent({ advertising: true }, ID));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        setCookie(serializeConsent({ advertising: false }, ID));
        return new Response("{}", { status: 200 });
      })
    );
    const reload = vi.fn();
    expect(await saveConsent({ advertising: false }, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    // Granting, or rejecting when nothing was granted, needs no reload.
    expect(await saveConsent({ advertising: false }, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("ConsentBanner", () => {
  it("is not shown when no optional category is in use (today)", async () => {
    render(<ConsentBanner categories={[]} />);
    await act(async () => {});
    expect(screen.queryByTestId("consent-banner")).toBeNull();
  });

  it("offers equal Accept and Reject, records the choice, then disappears", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const advertising = JSON.parse(String(init?.body)).advertising as boolean;
      setCookie(serializeConsent({ advertising }, ID));
      return new Response(JSON.stringify({ advertising }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<ConsentBanner categories={["advertising"]} />);
    await act(async () => {});
    const reject = screen.getByRole("button", { name: "Reject non-essential" });
    const accept = screen.getByRole("button", { name: "Accept all" });
    expect(reject.className).toBe(accept.className); // no deceptive emphasis
    await act(async () => fireEvent.click(reject));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/consent",
      expect.objectContaining({ method: "POST" })
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ advertising: false });
    expect(screen.queryByTestId("consent-banner")).toBeNull();
  });

  it("is not shown again once a choice exists", async () => {
    setCookie(serializeConsent({ advertising: false }, ID));
    render(<ConsentBanner categories={["advertising"]} />);
    await act(async () => {});
    expect(screen.queryByTestId("consent-banner")).toBeNull();
  });
});

describe("ConsentPreferences", () => {
  it("says honestly that nothing optional is in use", () => {
    render(<ConsentPreferences categories={[]} />);
    expect(screen.getByTestId("no-optional-categories")).toHaveTextContent(
      "No optional cookies or trackers are in use"
    );
  });

  it("advertising is unchecked by default (no pre-ticked boxes)", async () => {
    render(<ConsentPreferences categories={["advertising"]} />);
    await act(async () => {});
    expect(screen.getByRole("checkbox", { name: /Advertising/ })).not.toBeChecked();
  });
});
