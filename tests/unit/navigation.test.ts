import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { footerNav, primaryNav } from "@/config/site";
import { wheels } from "@/config/wheels";
import { cn } from "@/lib/cn";

const appDir = join(import.meta.dirname, "../../src/app");

describe("navigation config", () => {
  const hrefs = [...primaryNav, ...footerNav.flatMap((g) => g.links)].map((l) => l.href);

  it.each(hrefs)("%s maps to a page file", (href) => {
    const file = href === "/" ? "page.tsx" : `${href.slice(1)}/page.tsx`;
    expect(existsSync(join(appDir, file))).toBe(true);
  });
});

describe("wheels config", () => {
  it("has unique ids", () => {
    const ids = wheels.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("cn", () => {
  it("joins truthy class names", () => {
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });
});
