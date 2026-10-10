// @vitest-environment node
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildCsp, parseOrigins, securityHeaders } from "@/lib/server/csp";
import { logError, redact } from "@/lib/server/log";

const directive = (csp: string, name: string) =>
  csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("Content Security Policy (ADR-029)", () => {
  it("production: no eval, no framing, no plugins, no foreign scripts", () => {
    const csp = buildCsp({ production: true, https: true });
    expect(directive(csp, "script-src")).toBe("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("unsafe-eval");
    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(directive(csp, "base-uri")).toBe("base-uri 'self'");
    expect(directive(csp, "form-action")).toBe("form-action 'self'");
    expect(directive(csp, "frame-src")).toBe("frame-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("development allows eval and HMR websockets only in development", () => {
    const csp = buildCsp({ production: false });
    expect(directive(csp, "script-src")).toContain("'unsafe-eval'");
    expect(directive(csp, "connect-src")).toContain("ws:");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("adds ad and media origins only when configured", () => {
    const csp = buildCsp({
      production: true,
      adOrigins: ["https://ads.example.com"],
      mediaOrigins: ["https://media.example.com"],
    });
    expect(directive(csp, "script-src")).toContain("https://ads.example.com");
    expect(directive(csp, "frame-src")).toBe("frame-src https://ads.example.com");
    expect(directive(csp, "media-src")).toContain("https://media.example.com");
  });

  it("accepts only plain https origins", () => {
    expect(
      parseOrigins(
        "https://a.example.com, http://b.example.com javascript:alert(1) https://c.example.com/path https://d.example.com/ *"
      )
    ).toEqual(["https://a.example.com", "https://d.example.com"]);
    expect(parseOrigins(undefined)).toEqual([]);
  });

  it("never pins HSTS or upgrades requests for a local (http) production server", () => {
    const local = Object.fromEntries(
      securityHeaders({ production: true, https: false }).map((h) => [h.key, h.value])
    );
    expect(local["Strict-Transport-Security"]).toBeUndefined();
    expect(local["Content-Security-Policy"]).not.toContain("upgrade-insecure-requests");
  });

  it("sends HSTS only for an HTTPS production site and disables the legacy XSS auditor", () => {
    const prod = Object.fromEntries(
      securityHeaders({ production: true, https: true }).map((h) => [h.key, h.value])
    );
    const dev = Object.fromEntries(
      securityHeaders({ production: false }).map((h) => [h.key, h.value])
    );
    expect(prod["Strict-Transport-Security"]).toMatch(/max-age=\d{7,}/);
    expect(dev["Strict-Transport-Security"]).toBeUndefined();
    expect(prod["X-XSS-Protection"]).toBe("0");
    expect(prod["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(prod["X-Frame-Options"]).toBe("DENY");
  });
});

describe("no personal data in server logs", () => {
  it("redacts emails, IPs, tokens and URL credentials", () => {
    const out = redact(
      "user ada@example.com from 203.0.113.9 / 2001:db8::1 token aGVsbG8td29ybGQtdGhpcy1pcy1hLWxvbmctdG9rZW4 postgresql://user:secret@db.example.com/x"
    );
    expect(out).not.toMatch(/ada@example\.com|203\.0\.113\.9|secret|aGVsbG8/);
    expect(out).toContain("[email]");
    expect(out).toContain("[ip]");
    expect(out).toContain("[token]");
    expect(redact("x".repeat(1000)).length).toBeLessThanOrEqual(300);
  });

  it("logError logs only the event, fixed context and a redacted message", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logError(
      "contact_send_failed",
      { route: "POST /api/contact" },
      new Error("550 rejected <ada@example.com> from 198.51.100.4")
    );
    const [event, payload] = spy.mock.calls[0]!;
    expect(event).toBe("contact_send_failed");
    expect(JSON.stringify(payload)).not.toMatch(/ada@example|198\.51\.100\.4/);
    spy.mockRestore();
  });

  it("server code logs only through the redacting logger", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.tsx?$/.test(name) && !full.endsWith(join("server", "log.ts"))) {
          if (/console\.(log|info|warn|error|debug)\(/.test(readFileSync(full, "utf8")))
            offenders.push(full);
        }
      }
    };
    walk(join(process.cwd(), "src/lib"));
    walk(join(process.cwd(), "src/app/api"));
    expect(offenders).toEqual([]);
  });
});
