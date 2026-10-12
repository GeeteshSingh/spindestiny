import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ADMIN_COOKIE } from "@/lib/admin/service";
import { SESSION_COOKIE } from "@/lib/api/handlers";
import { CONSENT_COOKIE } from "@/lib/consent";
import { COOKIE_INVENTORY } from "@/lib/legal/cookie-inventory";
import { SOUND_STORAGE_KEY } from "@/components/spin/use-sound";
import { PLAYER_NAME_STORAGE_KEY } from "@/lib/players/display-name";
import { SupportSection } from "@/components/legal/support-section";
import { ContactForm } from "@/components/legal/contact-form";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const clearOperator = () => {
  for (const key of [
    "OPERATOR_NAME",
    "OPERATOR_ADDRESS",
    "SUPPORT_EMAIL",
    "GRIEVANCE_OFFICER_NAME",
    "GRIEVANCE_EMAIL",
    "GOVERNING_LAW",
    "POLICY_EFFECTIVE_DATE",
    "UPI_ID",
    "UPI_RECIPIENT_NAME",
    "SMTP_HOST",
  ])
    vi.stubEnv(key, "");
};

async function renderPage(path: string) {
  const mod = (await import(/* @vite-ignore */ `@/app/${path}/page`)) as {
    default: () => React.ReactElement;
  };
  return render(mod.default());
}

describe("legal pages render real content", () => {
  it.each([
    "privacy-policy",
    "terms",
    "cookie-policy",
    "refund-policy",
    "contact",
    "about",
    "accessibility",
    "privacy-choices",
  ])("%s renders with an h1 and substantial text", async (path) => {
    clearOperator();
    const { container } = await renderPage(path);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(container.textContent!.length).toBeGreaterThan(150); // same bar as routes.spec.ts
  });

  it("marks missing operator details instead of inventing them", async () => {
    clearOperator();
    await renderPage("privacy-policy");
    expect(screen.getAllByTestId("missing-operator-detail").length).toBeGreaterThanOrEqual(5);
    expect(document.body.textContent).toContain("to be confirmed");
    expect(document.body.textContent).not.toMatch(/Draft|required before launch|not yet published/);
  });

  it("states the review status honestly until a qualified review is recorded", async () => {
    clearOperator();
    await renderPage("terms");
    expect(screen.getByTestId("policy-status")).toHaveTextContent(
      "hasn't had an independent legal review yet"
    );
    vi.stubEnv("POLICY_LEGAL_REVIEW_COMPLETED", "true");
    vi.stubEnv("POLICY_EFFECTIVE_DATE", "2026-10-16");
    await renderPage("terms");
    const status = screen.getAllByTestId("policy-status").at(-1)!;
    expect(status).toHaveTextContent("Effective date: 16 October 2026");
    expect(status).not.toHaveTextContent("legal review");
  });

  it("promises automatic deletion only when the clean-up job can run", async () => {
    clearOperator();
    vi.stubEnv("CRON_SECRET", "");
    await renderPage("privacy-policy");
    expect(document.body.textContent).toContain("isn't switched on yet");
    vi.stubEnv("CRON_SECRET", "c".repeat(40));
    await renderPage("privacy-policy");
    expect(document.body.textContent).toContain("a daily clean-up deletes them 30 days later");
  });

  it("states the minimum age and that there are no ads or payments", async () => {
    clearOperator();
    await renderPage("terms");
    expect(document.body.textContent).toContain("intended for people aged 13 and over");
    expect(document.body.textContent).toContain("We don't verify ages");
    expect(document.body.textContent).not.toMatch(/guardian's permission|parent's permission/);
    expect(document.body.textContent).toContain("SpinDestiny shows no ads.");
    expect(document.body.textContent).toContain(
      "You may choose to support the project through UPI"
    );
    vi.stubEnv("DONATIONS_ENABLED", "false");
    await renderPage("terms");
    expect(document.body.textContent).toContain("We don't accept payments or contributions");
    vi.unstubAllEnvs();
  });

  it("how it works publishes the odds from the rules the server uses", async () => {
    await renderPage("how-it-works");
    const text = document.body.textContent ?? "";
    expect(text).toContain("Hero: 40%");
    expect(text).toContain("Villain: 40%");
    expect(text).toContain("Antihero: 20%");
    expect(text).toContain("score between 6 and 680");
    // Stat bands and trait-tier odds, computed here independently from the rules.
    const { CURRENT_RULES } = await import("@/lib/generation/rules");
    const pct = (w: number) => `${(w / 100) % 1 === 0 ? w / 100 : (w / 100).toFixed(1)}%`;
    for (const band of CURRENT_RULES.statBands)
      expect(text).toContain(`${band.label}${band.min}–${band.max}${pct(band.weight)}`);
    for (const wheel of CURRENT_RULES.traitWheels)
      for (const tier of CURRENT_RULES.tiers) {
        const w = wheel.options.filter((o) => o.tier === tier.id).reduce((n, o) => n + o.weight, 0);
        expect(text).toContain(pct(w));
      }
    expect(text).not.toMatch(/nobody can edit/i);
    expect(text).not.toMatch(/will be published|still being built/);
  });

  it("shows configured operator details", async () => {
    clearOperator();
    vi.stubEnv("OPERATOR_NAME", "Example Operator");
    vi.stubEnv("SUPPORT_EMAIL", "support@example.test");
    vi.stubEnv("POLICY_EFFECTIVE_DATE", "2026-11-01");
    await renderPage("privacy-policy");
    expect(document.body.textContent).toContain("Example Operator");
    expect(document.body.textContent).toContain("support@example.test");
    expect(document.body.textContent).toContain("Effective date: 1 November 2026");
  });

  it("the refund page shows the UPI QR and ID by default, and nothing when switched off", async () => {
    clearOperator();
    await renderPage("refund-policy");
    expect(screen.getByTestId("upi-qr")).toBeTruthy();
    expect(screen.getByTestId("upi-id")).toHaveTextContent("geetesh@axis");
    expect(document.body.textContent).toContain("no receipt or tax certificate is issued");
    expect(screen.getByRole("link", { name: "Open in a UPI app" }).getAttribute("href")).toBe(
      "upi://pay?pa=geetesh@axis&cu=INR"
    );
    vi.stubEnv("DONATIONS_ENABLED", "false");
    const off = await renderPage("refund-policy");
    expect(off.container.textContent).toContain("doesn't accept contributions at the moment");
    expect(off.container.querySelector("[data-testid='upi-qr']")).toBeNull();
    vi.unstubAllEnvs();
  });

  it("the contact page offers no form without SMTP settings", async () => {
    clearOperator();
    await renderPage("contact");
    expect(screen.queryByRole("button", { name: "Send message" })).toBeNull();
    expect(document.body.textContent).toContain("The contact form isn't available");
  });
});

describe("cookie inventory matches what the code stores", () => {
  it("lists exactly the cookies and storage keys in use", () => {
    expect(COOKIE_INVENTORY.map((r) => r.name).sort()).toEqual(
      [
        SESSION_COOKIE,
        ADMIN_COOKIE,
        CONSENT_COOKIE,
        SOUND_STORAGE_KEY,
        PLAYER_NAME_STORAGE_KEY,
      ].sort()
    );
  });

  it("no source file sets a cookie or browser storage item that isn't listed", () => {
    const listed = new Set(COOKIE_INVENTORY.map((r) => r.name));
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(name)) files.push(full);
      }
    };
    walk(join(process.cwd(), "src"));
    const found = new Set<string>();
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      if (
        /cookies\.set\(|document\.cookie\s*=|localStorage\.setItem|sessionStorage\.setItem/.test(
          text
        )
      )
        found.add(file);
    }
    // Every file that writes storage must only use listed names (checked via constants).
    for (const file of found) {
      const text = readFileSync(file, "utf8");
      const usesListed =
        [...listed].some((n) => text.includes(n)) ||
        /SESSION_COOKIE|ADMIN_COOKIE|CONSENT_COOKIE|SOUND_STORAGE_KEY/.test(text);
      expect(usesListed, file).toBe(true);
    }
    expect(found.size).toBeGreaterThan(0);
  });
});

describe("donations can't touch game state", () => {
  it("the support section: QR, visible UPI ID, copy, no request to our server, no success claim", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    const { qrCode } = await import("@/lib/server/upi-qr");
    const link = "upi://pay?pa=geetesh@axis&cu=INR";
    render(
      <SupportSection
        donation={{ upiId: "geetesh@axis", recipient: null }}
        link={link}
        qr={qrCode(link)}
      />
    );
    const section = screen.getByTestId("support-section");
    expect(
      within(section).getByRole("img", { name: "QR code to pay the UPI ID geetesh@axis" })
    ).toBeTruthy();
    expect(within(section).getByTestId("upi-id")).toHaveTextContent("geetesh@axis");
    const open = within(section).getByRole("link", { name: "Open in a UPI app" });
    expect(open.getAttribute("href")).toBe(link);
    expect(open.getAttribute("href")).not.toContain("am=");
    await act(async () =>
      fireEvent.click(within(section).getByRole("button", { name: "Copy UPI ID" }))
    );
    expect(writeText).toHaveBeenCalledWith("geetesh@axis");
    expect(within(section).getByRole("status")).toHaveTextContent("UPI ID copied.");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(section.textContent).not.toMatch(
      /thank you for (your )?(donat|support|payment)|payment (successful|received)/i
    );
    expect(section.textContent).toContain("entirely voluntary");
    expect(section.textContent).toContain(
      "never changes a character, the odds, rarity or rankings"
    );
    vi.unstubAllGlobals();
  });

  it("the support section explains when copying fails", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: {
        writeText: vi.fn(async () => {
          throw new Error("denied");
        }),
      },
    });
    const { qrCode } = await import("@/lib/server/upi-qr");
    const link = "upi://pay?pa=geetesh@axis&cu=INR";
    const view = render(
      <SupportSection
        donation={{ upiId: "geetesh@axis", recipient: null }}
        link={link}
        qr={qrCode(link)}
      />
    );
    await act(async () => fireEvent.click(view.getByRole("button", { name: "Copy UPI ID" })));
    expect(view.getByRole("status")).toHaveTextContent("Couldn't copy automatically");
    vi.unstubAllGlobals();
  });

  it("the spin page hides the section without configuration", async () => {
    const { SpinExperience } = await import("@/components/spin/spin-experience");
    const { wheelPresentation } = await import("@/components/spin/presentation");
    render(<SpinExperience wheels={wheelPresentation()} hasSessionCookie={false} support={null} />);
    expect(screen.queryByTestId("support-section")).toBeNull();
  });

  it("no API route exists for donations", () => {
    const api = join(process.cwd(), "src/app/api");
    const routes: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else routes.push(full.replace(api, ""));
      }
    };
    walk(api);
    expect(routes.filter((r) => /donat|upi|payment/i.test(r))).toEqual([]);
  });
});

describe("contact form: XSS", () => {
  it("shows server messages as text, never as markup", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: { message: '<img src=x onerror="window.__xss=1">bad' } }),
            { status: 400 }
          )
      )
    );
    render(<ContactForm />);
    fireEvent.change(screen.getByLabelText("Email for our reply"), {
      target: { value: "a@b.test" },
    });
    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "<script>alert(1)</script> hello" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send message" })));
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain('<img src=x onerror="window.__xss=1">bad');
    expect(alert.querySelector("img")).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
    expect(document.querySelector("script")).toBeNull();
  });
});

describe("site footer", () => {
  it("names the operator and support email when configured, never invents them", async () => {
    const { SiteFooter } = await import("@/components/layout/site-footer");
    vi.stubEnv("OPERATOR_NAME", "");
    vi.stubEnv("SUPPORT_EMAIL", "");
    const empty = render(<SiteFooter />);
    expect(empty.getByTestId("footer-operator")).toHaveTextContent(
      "SpinDestiny is run by Geetesh Singh (GitHub). See the contact page."
    );
    expect(empty.getByRole("link", { name: "GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/GeeteshSingh"
    );
    expect(empty.container.textContent).not.toMatch(/in development|before launch/);
    empty.unmount();
    vi.stubEnv("OPERATOR_NAME", "Example Operator");
    vi.stubEnv("SUPPORT_EMAIL", "support@example.test");
    const set = render(<SiteFooter />);
    expect(set.getByTestId("footer-operator")).toHaveTextContent(
      "SpinDestiny is run by Example Operator (GitHub). Questions or problems: support@example.test."
    );
  });
});

describe("policy effective date", () => {
  it("accepts real calendar dates only", async () => {
    const { isCalendarDate, loadBusiness } = await import("@/lib/server/business");
    for (const ok of ["2026-10-16", "2028-02-29", "2026-12-31"])
      expect(isCalendarDate(ok), ok).toBe(true);
    for (const bad of [
      "2026-02-31",
      "2026-13-01",
      "2027-02-29",
      "2026-00-10",
      "2026-1-5",
      "16-10-2026",
      "2026-10-16T00:00:00Z",
      "",
    ])
      expect(isCalendarDate(bad), bad).toBe(false);
    const b = loadBusiness({ POLICY_EFFECTIVE_DATE: "2026-02-31" });
    expect(b.policyEffectiveDate).toBeNull();
    expect(b.invalid).toContain("POLICY_EFFECTIVE_DATE");
  });
});

describe("contact page without operator details", () => {
  it("never points at a support email that isn't configured", async () => {
    for (const key of [
      "OPERATOR_NAME",
      "OPERATOR_ADDRESS",
      "SUPPORT_EMAIL",
      "GRIEVANCE_OFFICER_NAME",
      "GRIEVANCE_EMAIL",
      "SMTP_HOST",
    ])
      vi.stubEnv(key, "");
    const mod = (await import(/* @vite-ignore */ "@/app/contact/page")) as {
      default: () => React.ReactElement;
    };
    const view = render(mod.default());
    expect(view.container.textContent).not.toMatch(/above|Grievance officer/);
    expect(view.container.textContent).toContain("Complaints and data requests: to be confirmed");
    view.unmount();
    vi.stubEnv("SUPPORT_EMAIL", "support@example.test");
    const set = render(mod.default());
    expect(
      set.getAllByRole("link", { name: "support@example.test" }).length
    ).toBeGreaterThanOrEqual(2);
    vi.unstubAllEnvs();
  });
});

describe("privacy wording", () => {
  it("describes what is processed without blanket or unverified claims", async () => {
    vi.stubEnv("SMTP_HOST", "");
    const mod = (await import(/* @vite-ignore */ "@/app/privacy-policy/page")) as {
      default: () => React.ReactElement;
    };
    const view = render(mod.default());
    const text = view.container.textContent ?? "";
    expect(text).not.toMatch(/knowingly collect|United States|guardian's permission/);
    expect(text).toContain("To run the game");
    expect(text).toContain("For security and hosting");
    expect(text).toContain("may process data outside India");
    expect(text).toContain("we usually have no way to contact visitors");
    expect(text).toContain("We don't verify ages and have no accounts or parental-consent process");
    view.unmount();
    vi.unstubAllEnvs();
  });

  it("the about page doesn't claim nobody can change a character", async () => {
    const mod = (await import(/* @vite-ignore */ "@/app/about/page")) as {
      default: () => React.ReactElement;
    };
    const view = render(mod.default());
    expect(view.container.textContent).not.toMatch(/Nobody, including us/);
    expect(view.container.textContent).toContain("moderators can hide one");
    view.unmount();
  });
});

describe("share image", () => {
  it("shows the odds from the rules the server uses", async () => {
    const { shareImageChips } = await import("@/lib/share/og");
    const { CURRENT_RULES } = await import("@/lib/generation/rules");
    expect(shareImageChips().map((c) => c.label)).toEqual(
      CURRENT_RULES.alignments.map((a) => `${a.label} ${a.weight / 100}%`)
    );
    expect(shareImageChips().map((c) => c.label)).toEqual([
      "Hero 40%",
      "Villain 40%",
      "Antihero 20%",
    ]);
  });
});

describe("about and contact show the owner's confirmed details only", () => {
  const clear = () => {
    for (const key of ["OPERATOR_NAME", "SUPPORT_EMAIL", "SMTP_HOST", "OPERATOR_ADDRESS"])
      vi.stubEnv(key, "");
  };

  it("about names Geetesh Singh, links the public GitHub profile and has no placeholders", async () => {
    clear();
    const mod = (await import(/* @vite-ignore */ "@/app/about/page")) as {
      default: () => React.ReactElement;
    };
    const view = render(mod.default());
    const text = view.container.textContent!;
    expect(text).toContain("made and run by Geetesh Singh, a data engineer and web developer");
    expect(text).not.toMatch(/to be confirmed|lorem|placeholder|example\.com/i);
    expect(within(view.container).getByRole("link", { name: "GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/GeeteshSingh"
    );
    // The SpinDestiny repository is private: never linked.
    expect(view.container.innerHTML).not.toContain("github.com/GeeteshSingh/");
  });

  it("contact offers GitHub and invents no email, LinkedIn or setup placeholder", async () => {
    clear();
    const mod = (await import(/* @vite-ignore */ "@/app/contact/page")) as {
      default: () => React.ReactElement;
    };
    const view = render(mod.default());
    const html = view.container.innerHTML;
    expect(view.container.textContent).toContain("Operator: Geetesh Singh");
    expect(view.container.textContent).not.toContain("being set up");
    expect(html).not.toMatch(/mailto:|linkedin|twitter\.com|x\.com\//i);
    const links = within(view.container)
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"))
      .filter((h) => h?.startsWith("http"));
    expect(new Set(links)).toEqual(new Set(["https://github.com/GeeteshSingh"]));
  });
});
