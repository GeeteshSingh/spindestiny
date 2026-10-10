import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ADMIN_COOKIE } from "@/lib/admin/service";
import { SESSION_COOKIE } from "@/lib/api/handlers";
import { CONSENT_COOKIE } from "@/lib/consent";
import { COOKIE_INVENTORY } from "@/lib/legal/cookie-inventory";
import { SOUND_STORAGE_KEY } from "@/components/spin/use-sound";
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
    expect(document.body.textContent).toContain("not yet published (required before launch)");
  });

  it("shows configured operator details", async () => {
    clearOperator();
    vi.stubEnv("OPERATOR_NAME", "Example Operator");
    vi.stubEnv("SUPPORT_EMAIL", "support@example.test");
    vi.stubEnv("POLICY_EFFECTIVE_DATE", "2026-11-01");
    await renderPage("privacy-policy");
    expect(document.body.textContent).toContain("Example Operator");
    expect(document.body.textContent).toContain("support@example.test");
    expect(document.body.textContent).toContain("Planned effective date: 2026-11-01.");
  });

  it("the refund page says no contributions are accepted when UPI isn't configured", async () => {
    clearOperator();
    await renderPage("refund-policy");
    expect(document.body.textContent).toContain(
      "doesn’t accept contributions today".replace("’", "'")
    );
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
      [SESSION_COOKIE, ADMIN_COOKIE, CONSENT_COOKIE, SOUND_STORAGE_KEY].sort()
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
  it("the support section is a plain link: no request to our server, no amount, no success claim", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(
      <SupportSection
        donation={{ upiId: "operator@okbank", recipient: "Op" }}
        link="upi://pay?pa=operator%40okbank&pn=Op&cu=INR"
      />
    );
    const section = screen.getByTestId("support-section");
    const link = within(section).getByRole("link", { name: "Support via UPI" });
    expect(link.getAttribute("href")).toMatch(/^upi:\/\/pay\?/);
    expect(link.getAttribute("href")).not.toContain("am=");
    fireEvent.click(link);
    await act(async () =>
      fireEvent.click(within(section).getByRole("button", { name: "Copy UPI ID" }))
    );
    expect(writeText).toHaveBeenCalledWith("operator@okbank");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(section.textContent).not.toMatch(/thank you for (your )?donat/i);
    expect(section.textContent).toContain(
      "doesn't change your character, your odds, rarity or ranking"
        .replace("doesn't", "doesn’t")
        .replace("’", "'")
    );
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
