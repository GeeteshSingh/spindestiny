import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { hashIdempotencyKey } from "@/lib/sessions/crypto";
import { committedCharacter, countSessionsByKeyHash } from "./db";
import { viewportWidths } from "./routes";

/**
 * Phase 4: the spin experience against the real API and a disposable database.
 */

const WHEELS = [
  ["alignment", "alignment"],
  ["strength", "strength"],
  ["speed", "speed"],
  ["intelligence", "intelligence"],
  ["durability", "durability"],
  ["stamina", "stamina"],
  ["luck", "luck"],
  ["power", "primary power"],
  ["ability", "secondary ability"],
  ["weapon", "weapon"],
  ["companion", "companion"],
] as const;
type Db = Awaited<ReturnType<typeof committedCharacter>>;

const optionLabel = (wheel: string, id: string) =>
  rulesV1.traitWheels.find((w) => w.id === wheel)!.options.find((o) => o.id === id)!.label;

/** What the UI must show for a wheel, derived from the committed database row. */
function expected(db: Db, wheel: string): string {
  if (wheel === "alignment") return db.alignment === "HERO" ? "Hero" : "Villain";
  if (["power", "ability", "weapon", "companion"].includes(wheel)) {
    return optionLabel(wheel, db[`${wheel}Id` as "powerId"]);
  }
  return String(db[wheel]);
}

const card = (page: Page, id: string) => page.locator(`[data-wheel="${id}"]`);

async function startCharacter(page: Page) {
  await page.goto("/spin");
  await page.getByRole("button", { name: "Start a new character" }).click();
  await expect(page.getByRole("button", { name: "Spin strength" })).toBeEnabled();
}

async function revealedText(page: Page, id: string) {
  await expect(card(page, id)).toHaveAttribute("data-status", "revealed", { timeout: 10_000 });
  return (await card(page, id).getByTestId("wheel-result").locator("p").first().innerText()).trim();
}

/** Holds matching requests until released, then forwards them to the real server. */
function hold(page: Page, pattern: string) {
  const held: { route: Route; release: () => Promise<unknown> }[] = [];
  const waiters: (() => void)[] = [];
  void page.route(pattern, (route) => {
    let resolveBody: (value: unknown) => void;
    const body = new Promise((r) => (resolveBody = r));
    held.push({
      route,
      release: async () => {
        const response = await route.fetch();
        const json = await response.json();
        await route.fulfill({ response, json });
        resolveBody(json);
        return json;
      },
    });
    void body;
    waiters.shift()?.();
  });
  return {
    held,
    next: () => (held.length > 0 ? Promise.resolve() : new Promise<void>((r) => waiters.push(r))),
  };
}

test.describe("session lifecycle", () => {
  test("a double click creates one session, and a refresh resumes it", async ({
    page,
    context,
  }) => {
    const starts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/sessions")) {
        starts.push(r.headers()["idempotency-key"]!);
      }
    });
    await page.goto("/spin");
    await page.getByRole("button", { name: "Start a new character" }).dblclick();
    await expect(page.getByRole("button", { name: "Spin strength" })).toBeEnabled();
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(await countSessionsByKeyHash(hashIdempotencyKey(starts[0]!))).toBe(1);

    await page.getByRole("button", { name: "Spin strength" }).click();
    const strength = await revealedText(page, "strength");
    await page.reload();
    expect(await revealedText(page, "strength")).toBe(strength);
    await expect(page.getByRole("button", { name: "Spin speed" })).toBeEnabled();
    expect(starts).toHaveLength(1); // resumed through the cookie, no new start
    expect(String((await committedCharacter(context)).strength)).toBe(strength);
  });

  test("a lost start response is retried with the same key and replays the same session", async ({
    page,
    context,
  }) => {
    const keys: string[] = [];
    let first = true;
    await page.route("**/api/sessions", async (route) => {
      keys.push(route.request().headers()["idempotency-key"]!);
      if (first) {
        first = false;
        await route.fetch(); // the server commits the session...
        // ...but the response is lost. route.fetch() shares the context's cookie jar, so
        // drop the Set-Cookie it applied: a truly lost response never delivers it.
        await context.clearCookies();
        await route.abort("failed");
        return;
      }
      await route.continue();
    });
    const replay = page.waitForResponse(
      (r) => r.url().endsWith("/api/sessions") && r.request().method() === "POST" && r.ok()
    );
    await page.goto("/spin");
    await page.getByRole("button", { name: "Start a new character" }).click();
    expect(await (await replay).json()).toMatchObject({ outcome: "replayed" });
    await expect(page.getByRole("button", { name: "Spin strength" })).toBeEnabled();
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
    expect(await countSessionsByKeyHash(hashIdempotencyKey(keys[0]!))).toBe(1);
    await committedCharacter(context); // exactly one session for this cookie
  });

  test("the idempotency key never reaches the URL or browser storage", async ({ page }) => {
    const keys: string[] = [];
    page.on("request", (r) => {
      const key = r.headers()["idempotency-key"];
      if (key) keys.push(key);
    });
    await startCharacter(page);
    const storage = await page.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage })
    );
    expect(keys).toHaveLength(1);
    expect(page.url()).not.toContain(keys[0]!);
    expect(storage).not.toContain(keys[0]!);
    expect(await page.evaluate(() => document.cookie)).not.toContain("sd_session"); // HttpOnly
  });
});

test.describe("revealing wheels", () => {
  test("nothing is shown before the server commits; the animation lands on the server value", async ({
    page,
    context,
  }) => {
    await startCharacter(page);
    const reveals = hold(page, "**/api/sessions/current/reveals");
    await page.getByRole("button", { name: "Spin luck" }).click();
    await reveals.next();

    const luck = card(page, "luck");
    await expect(luck).toHaveAttribute("data-status", "pending");
    await expect(luck.getByRole("button", { name: "Spinning luck" })).toHaveAttribute(
      "aria-busy",
      "true"
    );
    await expect(luck.getByTestId("reel")).toHaveCount(0);
    await expect(luck.getByTestId("wheel-result")).toHaveCount(0);

    const body = (await reveals.held[0]!.release()) as { result: { value: number } };
    await expect(luck.getByTestId("reel")).toBeVisible();
    await expect(luck.getByTestId("reel").locator("li").last()).toHaveText(
      String(body.result.value)
    );
    expect(await revealedText(page, "luck")).toBe(String(body.result.value));
    expect(String((await committedCharacter(context)).luck)).toBe(String(body.result.value));
  });

  test("duplicate clicks send one reveal request", async ({ page }) => {
    await startCharacter(page);
    let reveals = 0;
    page.on("request", (r) => {
      if (r.url().endsWith("/api/sessions/current/reveals")) reveals++;
    });
    await page.getByRole("button", { name: "Spin speed" }).dblclick();
    await revealedText(page, "speed");
    expect(reveals).toBe(1);
  });

  test("independent wheels resolving out of order keep their own committed results", async ({
    page,
    context,
  }) => {
    await startCharacter(page);
    const reveals = hold(page, "**/api/sessions/current/reveals");
    await page.getByRole("button", { name: "Spin stamina" }).click();
    await reveals.next();
    await page.getByRole("button", { name: "Spin primary power" }).click();
    await expect.poll(() => reveals.held.length).toBe(2);
    await reveals.held[1]!.release(); // power first
    await revealedText(page, "power");
    await expect(card(page, "stamina")).toHaveAttribute("data-status", "pending");
    await reveals.held[0]!.release(); // then stamina
    const db = await committedCharacter(context);
    expect(await revealedText(page, "stamina")).toBe(expected(db, "stamina"));
    expect(await revealedText(page, "power")).toBe(expected(db, "power"));
  });

  test("a response lost after the server committed is retried and shows the committed result", async ({
    page,
    context,
  }) => {
    await startCharacter(page);
    let attempts = 0;
    await page.route("**/api/sessions/current/reveals", async (route) => {
      attempts++;
      if (attempts === 1) {
        await route.fetch(); // committed on the server
        await route.abort("timedout");
        return;
      }
      await route.continue();
    });
    await page.getByRole("button", { name: "Spin primary power" }).click();
    const shown = await revealedText(page, "power");
    const db = await committedCharacter(context);
    expect(attempts).toBe(2);
    expect(shown).toBe(expected(db, "power"));
    expect(db.revealed).toEqual(["power"]);
  });

  test("a failed reveal shows an error and a retry, never a result", async ({ page, context }) => {
    await startCharacter(page);
    await page.route("**/api/sessions/current/reveals", (route) =>
      route.fulfill({ status: 500, json: { error: { code: "internal", message: "x" } } })
    );
    await page.getByRole("button", { name: "Spin weapon" }).click();
    const weapon = card(page, "weapon");
    await expect(weapon).toHaveAttribute("data-status", "failed");
    await expect(weapon.getByRole("alert")).toContainText("Something went wrong");
    await expect(weapon.getByTestId("wheel-result")).toHaveCount(0);
    const db = await committedCharacter(context);
    await expect(page.locator("main")).not.toContainText(expected(db, "weapon"));

    await page.unroute("**/api/sessions/current/reveals");
    await page.getByRole("button", { name: "Retry weapon" }).click();
    expect(await revealedText(page, "weapon")).toBe(expected(db, "weapon"));
  });

  test("no unrevealed result is present in the page", async ({ page, context }) => {
    await startCharacter(page);
    const db = await committedCharacter(context);
    const main = page.locator("main");
    await expect(main).not.toContainText(db.name);
    for (const wheel of ["power", "ability", "weapon", "companion"]) {
      await expect(main).not.toContainText(expected(db, wheel));
    }
    await page.getByRole("button", { name: "Spin primary power" }).click();
    await revealedText(page, "power");
    await expect(main).toContainText(expected(db, "power"));
    await expect(main).not.toContainText(db.name);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("no spinning animation fires, but results are still announced", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __reels: number; __keyframeAnimations: string[] };
      w.__reels = 0;
      w.__keyframeAnimations = [];
      document.addEventListener(
        "animationstart",
        (e) => w.__keyframeAnimations.push(e.animationName),
        true
      );
      new MutationObserver((records) => {
        for (const r of records) {
          for (const n of r.addedNodes) {
            if (
              n instanceof HTMLElement &&
              (n.matches("[data-testid=reel]") || n.querySelector("[data-testid=reel]"))
            ) {
              w.__reels++;
            }
          }
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await startCharacter(page);
    await page.getByRole("button", { name: "Spin luck" }).click();
    const luck = await revealedText(page, "luck");
    await expect(page.getByTestId("announcer")).toContainText(`Luck: ${luck}.`);
    await page.getByRole("button", { name: "Reveal all remaining" }).click();
    await expect(page.getByTestId("completed-character")).toBeVisible();
    // No keyframe animation started at any point in the flow (reel, spinner, drift).
    expect(
      await page.evaluate(
        () => (window as unknown as { __keyframeAnimations: string[] }).__keyframeAnimations
      )
    ).toEqual([]);
    // Colour transitions on buttons are fine; nothing may move or rotate.
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running")
        .map((a) =>
          a instanceof CSSAnimation ? a.animationName : (a as CSSTransition).transitionProperty
        )
        .filter((p) => !/color$/.test(p))
    );
    expect(moving).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { __reels: number }).__reels)).toBe(0);
  });

  test("the whole flow works by keyboard alone; the card matches the server and survives a refresh", async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/spin");
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const name = await page.evaluate(() => document.activeElement?.textContent ?? "");
      if (name.includes("Start a new character")) break;
    }
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Spin alignment" })).toBeFocused();

    for (let i = 0; i < WHEELS.length; i++) {
      const [id, label] = WHEELS[i]!;
      await expect(page.getByRole("button", { name: `Spin ${label}` })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(card(page, id)).toHaveAttribute("data-status", "revealed");
      if (i < WHEELS.length - 1) await page.keyboard.press("Tab");
    }

    const completed = page.getByTestId("completed-character");
    const db = await committedCharacter(context);
    await expect(completed.getByRole("heading", { name: db.name })).toBeFocused();
    await expect(page.getByTestId("announcer")).toContainText(`Character complete: ${db.name}.`);
    expect(db.sessionStatus).toBe("COMPLETED");

    const rarity = db.rarity.charAt(0) + db.rarity.slice(1).toLowerCase();
    const check = async () => {
      await expect(completed).toContainText(db.name);
      await expect(completed).toContainText(rarity);
      await expect(completed).toContainText(`Score ${db.score}`);
      await expect(completed).toContainText(db.alignment === "HERO" ? "Hero" : "Villain");
      for (const wheel of ["power", "ability", "weapon", "companion"]) {
        await expect(completed).toContainText(expected(db, wheel));
      }
      for (const [id] of WHEELS) expect(await revealedText(page, id)).toBe(expected(db, id));
    };
    await check();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Share character" })).toBeFocused();

    await page.reload();
    await check();
    expect(errors).toEqual([]);
  });
});

test.describe("completed character", () => {
  test.use({ reducedMotion: "reduce" });

  async function complete(page: Page) {
    await startCharacter(page);
    await page.getByRole("button", { name: "Reveal all remaining" }).click();
    await expect(page.getByTestId("completed-character")).toBeVisible();
  }

  test("is shown only once the server reports the session complete", async ({ page, context }) => {
    await startCharacter(page);
    for (const [id, label] of WHEELS.slice(0, 10)) {
      await page.getByRole("button", { name: `Spin ${label}` }).click();
      await revealedText(page, id);
    }
    await expect(page.getByTestId("completed-character")).toHaveCount(0);
    expect((await committedCharacter(context)).sessionStatus).toBe("OPEN");
    await page.getByRole("button", { name: "Spin companion" }).click();
    await expect(page.getByTestId("completed-character")).toBeVisible();
    expect((await committedCharacter(context)).sessionStatus).toBe("COMPLETED");
  });

  test("shares the canonical URL with the native share sheet", async ({ page, context }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: unknown[] };
      w.__shared = [];
      Object.defineProperty(navigator, "share", {
        value: async (data: unknown) => void w.__shared.push(data),
        configurable: true,
      });
    });
    await complete(page);
    await page.getByRole("button", { name: "Share character" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Shared." })).toBeVisible();
    const db = await committedCharacter(context);
    const shared = await page.evaluate(
      () => (window as unknown as { __shared: { url: string }[] }).__shared
    );
    expect(shared).toHaveLength(1);
    expect(shared[0]!.url).toBe(new URL(`/characters/${db.id}`, page.url()).toString());
    expect(JSON.stringify(shared)).not.toMatch(/sd_session|idempotency/i);
  });

  test("a dismissed share sheet is not reported as an error", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", {
        value: async () => {
          throw new DOMException("dismissed", "AbortError");
        },
        configurable: true,
      });
    });
    await complete(page);
    await page.getByRole("button", { name: "Share character" }).click();
    await expect(page.getByLabel("Character link")).toHaveCount(0);
    await expect(page.getByText("Link copied")).toHaveCount(0);
  });

  test("falls back to copying the link to the clipboard", async ({
    page,
    context,
    browserName,
  }) => {
    // Firefox has no clipboard permissions to grant; it allows these reads in tests.
    if (browserName === "chromium") {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    }
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    });
    await complete(page);
    await page.getByRole("button", { name: "Share character" }).click();
    await expect(page.getByText("Link copied to your clipboard.")).toBeVisible();
    const db = await committedCharacter(context);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      new URL(`/characters/${db.id}`, page.url()).toString()
    );
  });

  test("shows the link for manual copying when the clipboard fails", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async () => Promise.reject(new Error("denied")) },
        configurable: true,
      });
    });
    await complete(page);
    await page.getByRole("button", { name: "Share character" }).click();
    await expect(page.getByLabel("Character link")).toHaveValue(/\/characters\/[0-9a-z]{12}$/);
  });

  test("has no horizontal overflow at the required widths, before and after completion", async ({
    page,
  }) => {
    const overflow = async () => {
      const offenders: string[] = [];
      for (const width of viewportWidths) {
        await page.setViewportSize({ width, height: 900 });
        const sw = await page.evaluate(() => document.documentElement.scrollWidth);
        if (sw > width) offenders.push(`${width}: ${sw}`);
      }
      return offenders;
    };
    await startCharacter(page);
    await page.getByRole("button", { name: "Spin primary power" }).click();
    await revealedText(page, "power");
    expect(await overflow()).toEqual([]);
    await page.getByRole("button", { name: "Reveal all remaining" }).click();
    await expect(page.getByTestId("completed-character")).toBeVisible();
    expect(await overflow()).toEqual([]);
  });

  test("passes axe mid-session and after completion", async ({ page }) => {
    const scan = async () =>
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
          .analyze()
      ).violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    await startCharacter(page);
    await page.getByRole("button", { name: "Spin luck" }).click();
    await revealedText(page, "luck");
    expect(await scan()).toEqual([]);
    await page.getByRole("button", { name: "Reveal all remaining" }).click();
    await expect(page.getByTestId("completed-character")).toBeVisible();
    expect(await scan()).toEqual([]);
  });
});
