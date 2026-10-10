import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatDate, withArticle } from "@/lib/format";

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => incoming.headers }));

const { publicOrigin } = await import("@/lib/server/public-data");

beforeEach(() => {
  incoming.headers = new Headers();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("publicOrigin", () => {
  it("prefers the configured site URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://spindestiny.example/some/path");
    incoming.headers = new Headers({ host: "evil.example" });
    expect(await publicOrigin()).toBe("https://spindestiny.example");
  });

  it("falls back to the request host", async () => {
    incoming.headers = new Headers({ host: "localhost:3100" });
    expect(await publicOrigin()).toBe("http://localhost:3100");
    incoming.headers = new Headers({ host: "preview.example", "x-forwarded-proto": "https" });
    expect(await publicOrigin()).toBe("https://preview.example");
  });

  it.each(["evil.example/<script>", "a b", "host:99999999", 'x"onload=1'])(
    "never echoes a malformed host (%j)",
    async (host) => {
      incoming.headers = new Headers({ "x-forwarded-host": host });
      expect(await publicOrigin()).toBe("http://localhost:3000");
    }
  );
});

describe("formatDate", () => {
  it("formats in UTC regardless of the process time zone", () => {
    expect(formatDate("2026-10-10T23:59:59.999Z")).toBe("10 Oct 2026");
    expect(formatDate("2026-10-11T00:00:00.000Z")).toBe("11 Oct 2026");
  });
});

describe("withArticle", () => {
  it.each([
    ["common hero", "a common hero"],
    ["uncommon villain", "an uncommon villain"],
    ["rare hero", "a rare hero"],
    ["epic villain", "an epic villain"],
    ["legendary hero", "a legendary hero"],
  ])("%s → %s", (phrase, expected) => {
    expect(withArticle(phrase)).toBe(expected);
  });
});
