import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { committedCharacter } from "./db";
import { viewportWidths } from "./routes";

/**
 * Phase 5: public character pages and leaderboards against the real server and a
 * disposable database. Other tests complete characters in parallel, so assertions use
 * invariants that hold under the documented consistency model (API.md): keyset pages
 * never duplicate or reorder rows, while ranks can shift between requests.
 */

type Character = { id: string; name: string; score: number; rarity: string; alignment: string };
type Entry = { rank: number; id: string; score: number; createdAt: string; alignment: string };

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Completes one character through the public API, as a separate visitor. */
async function completeViaApi(baseURL: string): Promise<Character> {
  const ctx = await request.newContext({ baseURL });
  try {
    const start = await ctx.post("/api/sessions", {
      headers: { "idempotency-key": randomUUID() },
      data: { playerName: "E2E Player" },
    });
    expect(start.status()).toBe(201);
    const done = await ctx.post("/api/sessions/current/complete");
    expect(done.ok()).toBe(true);
    const body = await done.json();
    if (body.session.character) return body.session.character as Character;
    // An Antihero (rules v2) completes only after its Save/Destroy choice.
    expect(body.session.pendingChoice).toBe("antihero_path");
    const chosen = await ctx.post("/api/sessions/current/antihero-path", {
      data: { path: "save" },
    });
    expect(chosen.ok()).toBe(true);
    return (await chosen.json()).session.character as Character;
  } finally {
    await ctx.dispose();
  }
}

async function ensureCompleted(baseURL: string, atLeast: number) {
  const ctx = await request.newContext({ baseURL });
  const { entries } = await (await ctx.get("/api/leaderboards?limit=50")).json();
  await ctx.dispose();
  for (let i = entries.length; i < atLeast; i++) await completeViaApi(baseURL);
}

/** Waits until a streamed page has replaced its loading.tsx fallback with content. */
async function settled(page: Page) {
  await expect(page.locator("main [role=status]", { hasText: /^Loading/ })).toHaveCount(0);
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function boardEntries(api: APIRequestContext, board: string): Promise<Entry[]> {
  const all: Entry[] = [];
  let cursor: string | null = null;
  for (;;) {
    const qs: URLSearchParams = new URLSearchParams({
      board,
      limit: "50",
      ...(cursor ? { cursor } : {}),
    });
    const body: { entries: Entry[]; nextCursor: string | null } = await (
      await api.get(`/api/leaderboards?${qs}`)
    ).json();
    all.push(...body.entries);
    if (!body.nextCursor) return all;
    cursor = body.nextCursor;
  }
}

/** True when b comes after a in the approved order (score DESC, createdAt ASC, id ASC). */
function inOrder(a: Entry, b: Entry) {
  if (a.score !== b.score) return a.score > b.score;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt;
  return a.id < b.id;
}

const rowIds = (page: Page) =>
  page
    .getByTestId("leaderboard-entries")
    .locator("li")
    .evaluateAll((lis) => lis.map((li) => li.getAttribute("data-character-id")!));

test.describe("shared character page (full journey)", () => {
  test("play, share, open the link fresh, find it on its leaderboard and open it from there", async ({
    page,
    context,
    browser,
    baseURL,
    browserName,
  }) => {
    // Eleven paced reveals plus sharing and two more page loads.
    test.setTimeout(150_000);
    if (browserName === "chromium") {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    }
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    });

    // 1–3: start, reveal all 11 wheels one by one, check the completed card.
    await page.goto("/spin");
    // One click runs all 11 reveals (Phase 4 Amendment A); answer an Antihero choice.
    await page.getByRole("button", { name: "Spin Your Destiny" }).click();
    const completed = page.getByTestId("completed-character");
    const choice = page.getByTestId("antihero-choice");
    await expect(completed.or(choice)).toBeVisible({ timeout: 90_000 });
    if (await choice.isVisible())
      await choice.getByRole("button", { name: "Save Mankind" }).click();
    await expect(completed).toBeVisible();
    const db = await committedCharacter(context);
    expect(db.completedAt).not.toBeNull();
    await expect(completed.getByRole("heading", { name: db.name })).toBeVisible();

    // 4: share (clipboard fallback) and read the link.
    await page.getByRole("button", { name: "Share character" }).click();
    await expect(page.getByText("Link copied to your clipboard.")).toBeVisible();
    const sharedUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(sharedUrl).toBe(`${baseURL}/characters/${db.id}`);

    // 5–6: open it in a fresh context (no cookies) and see the same character.
    const fresh = await browser.newContext();
    const visitor = await fresh.newPage();
    const errors = watchErrors(visitor);
    const response = await visitor.goto(sharedUrl);
    expect(response?.status()).toBe(200);
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(db.name);
    await expect(
      visitor.getByText(capitalize(db.rarity.toLowerCase()), { exact: true }).first()
    ).toBeVisible();
    await expect(visitor.locator("main")).toContainText(`Score ${db.score}`);
    expect(await fresh.cookies()).toEqual([]);

    // 7–8: follow the side-board rank link and find the character in the right board/order.
    // Antiheroes (rules v2) are ranked only on the combined board.
    const side = ({ HERO: "heroes", VILLAIN: "villains", ANTIHERO: "all" } as const)[
      db.alignment as "HERO" | "VILLAIN" | "ANTIHERO"
    ];
    const others = (["heroes", "villains"] as const).filter((b) => b !== side);
    await visitor
      .getByTestId("character-facts")
      .getByRole("link", { name: /^Rank \d+/ })
      .last()
      .click();
    await expect(visitor).toHaveURL(
      new RegExp(side === "all" ? "/leaderboards$" : `/leaderboards/${side}$`)
    );
    await settled(visitor);
    let row = visitor.locator(`li[data-character-id="${db.id}"]`);
    for (let i = 0; i < 20 && (await row.count()) === 0; i++) {
      // Wait for this exact page: from page 2 on, the URL already contains a cursor.
      const href = await visitor.getByRole("link", { name: "Next page" }).getAttribute("href");
      await visitor.getByRole("link", { name: "Next page" }).click();
      await visitor.waitForURL((u) => u.pathname + u.search === href);
      await settled(visitor);
      row = visitor.locator(`li[data-character-id="${db.id}"]`);
    }
    await expect(row).toHaveCount(1);
    await expect(
      row.getByText({ HERO: "Hero", VILLAIN: "Villain", ANTIHERO: "Antihero" }[db.alignment]!, {
        exact: true,
      })
    ).toBeVisible();

    const api = fresh.request;
    // Position matches the API's authoritative listing (retried: other tests add characters).
    await expect
      .poll(async () => {
        const entries = await boardEntries(api, side);
        const index = entries.findIndex((e) => e.id === db.id);
        await visitor.reload();
        await settled(visitor);
        if ((await row.count()) === 0) return false; // moved to another page meanwhile
        const shown = Number((await row.locator("p").first().innerText()).replace(/\D/g, ""));
        return index + 1 === shown && entries[index]?.rank === shown;
      })
      .toBe(true);
    for (const other of others)
      expect((await boardEntries(api, other)).some((e) => e.id === db.id)).toBe(false);
    expect((await boardEntries(api, "all")).some((e) => e.id === db.id)).toBe(true);

    // 9: open it from the leaderboard.
    await row.getByRole("link", { name: db.name }).click();
    await expect(visitor).toHaveURL(new RegExp(`/characters/${db.id}$`));
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(db.name);
    expect(errors).toEqual([]);
    await fresh.close();
  });
});

test.describe("character page", () => {
  test("serves metadata for the requested character and a PNG preview", async ({
    page,
    baseURL,
  }) => {
    const c = await completeViaApi(baseURL!);
    await page.goto(`/characters/${c.id}`);
    await expect(page).toHaveTitle(`${c.name} | SpinDestiny`);
    const meta = (selector: string) => page.locator(selector).getAttribute("content");
    expect(await meta('meta[name="description"]')).toContain(`final score of ${c.score}`);
    expect(await meta('meta[property="og:title"]')).toBe(c.name);
    expect(await meta('meta[property="og:url"]')).toBe(`${baseURL}/characters/${c.id}`);
    expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(
      `${baseURL}/characters/${c.id}`
    );
    expect(await page.locator('meta[name="robots"]').count()).toBe(0);
    const image = await meta('meta[property="og:image"]');
    expect(image).toMatch(new RegExp(`/characters/${c.id}/opengraph-image`));
    const png = await page.request.get(new URL(image!).pathname + new URL(image!).search);
    expect(png.status()).toBe(200);
    expect(png.headers()["content-type"]).toBe("image/png");
  });

  test("unknown, malformed, unfinished and expired-looking ids are 404 everywhere, with no details", async ({
    page,
    context,
    request: api,
  }) => {
    // An unfinished character: its id is never exposed by the API, so read it from the DB.
    await page.goto("/spin");
    await page.getByRole("button", { name: "Spin Your Destiny" }).click();
    await page.getByRole("button", { name: "Pause" }).click(); // stays unfinished
    const unfinished = (await committedCharacter(context)).id;

    for (const id of [
      unfinished,
      "zzzzzzzzzzzz",
      "ZZZZZZZZZZZZ",
      "demo",
      "0a1b2c3d4e5",
      "%27%20OR%201%3D1",
    ]) {
      const res = await page.goto(`/characters/${id}`);
      expect(res?.status(), id).toBe(404);
      const html = await page.content();
      expect(html, id).not.toMatch(/prisma|stack|sessionId|tokenHash|postgres/i);
      expect((await api.get(`/api/characters/${id}`)).status(), id).toBe(404);
      expect((await api.get(`/characters/${id}/opengraph-image`)).status(), id).toBe(404);
    }
  });

  test("page source contains only public fields", async ({ page, baseURL }) => {
    const c = await completeViaApi(baseURL!);
    const html = await (await page.request.get(`/characters/${c.id}`)).text();
    for (const secret of [
      "sessionId",
      "tokenHash",
      "idempotencyKey",
      "rulesHash",
      "hiddenAt",
      "ipHash",
    ]) {
      expect(html).not.toContain(secret);
    }
  });
});

test.describe("leaderboards", () => {
  test.beforeAll(async ({ baseURL }) => {
    await ensureCompleted(baseURL!, 30); // more than one page of 25
  });

  test("pages through the full board in order with no duplicates", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/leaderboards");
    await settled(page);
    const seen: string[] = [];
    let previousLastRank = 0;
    for (let n = 0; n < 50; n++) {
      const ids = await rowIds(page);
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.length).toBeLessThanOrEqual(25); // never the whole board
      const ranks = await page
        .getByTestId("leaderboard-entries")
        .locator("li > p:first-child")
        .allInnerTexts();
      const numbers = ranks.map((r) => Number(r.replace(/\D/g, "")));
      numbers.forEach((r, i) => i > 0 && expect(r).toBe(numbers[i - 1]! + 1));
      expect(numbers[0]).toBeGreaterThan(previousLastRank);
      previousLastRank = numbers.at(-1)!;
      seen.push(...ids);
      const next = page.getByRole("link", { name: "Next page" });
      if ((await next.count()) === 0) break;
      // Wait for this exact page: from page 2 on, the URL already contains a cursor.
      const href = await next.getAttribute("href");
      await next.click();
      await page.waitForURL((u) => u.pathname + u.search === href);
      await settled(page);
      await expect(page.getByRole("link", { name: "Back to the top" })).toBeVisible();
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length).toBeGreaterThanOrEqual(30);
    await expect(page.getByText("You've reached the end of the leaderboard.")).toBeVisible();

    // The concatenated pages follow score DESC, createdAt ASC, id ASC.
    const byId = new Map((await boardEntries(page.request, "all")).map((e) => [e.id, e]));
    const ordered = seen.map((id) => byId.get(id)).filter((e): e is Entry => !!e);
    for (let i = 1; i < ordered.length; i++)
      expect(inOrder(ordered[i - 1]!, ordered[i]!)).toBe(true);
    expect(errors).toEqual([]);
  });

  for (const [board, label] of [
    ["heroes", "Hero"],
    ["villains", "Villain"],
  ] as const) {
    test(`${board} board lists only ${label.toLowerCase()}s`, async ({ page }) => {
      await page.goto(`/leaderboards/${board}`);
      await settled(page);
      const rows = page.getByTestId("leaderboard-entries").locator("li");
      const count = await rows.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        await expect(rows.nth(i).getByText(label, { exact: true })).toBeVisible();
      }
      const api = await boardEntries(page.request, board);
      const alignment = board === "heroes" ? "hero" : "villain";
      expect(api.every((e) => e.alignment === alignment)).toBe(true);
    });
  }

  test("invalid cursors show a recovery link instead of an error", async ({ page }) => {
    for (const q of ["cursor=%%%", "cursor=abc", "cursor=a&cursor=b"]) {
      const res = await page.goto(`/leaderboards?${q}`);
      expect(res?.status()).toBe(200);
      await settled(page);
      await expect(page.getByText("This page link isn't valid")).toBeVisible();
      await page.getByRole("link", { name: "Go to the top of the leaderboard" }).click();
      await expect(page).toHaveURL(/\/leaderboards$/);
    }
  });

  test("navigation reaches all three boards by keyboard", async ({ page }) => {
    await page.goto("/leaderboards");
    const views = page.getByRole("navigation", { name: "Leaderboard views" });
    for (const [name, url] of [
      ["Heroes", /\/leaderboards\/heroes$/],
      ["Villains", /\/leaderboards\/villains$/],
      ["All characters", /\/leaderboards$/],
    ] as const) {
      await settled(page);
      await views.getByRole("link", { name, exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(url);
      await settled(page);
      await expect(views.getByRole("link", { name, exact: true })).toHaveAttribute(
        "aria-current",
        "page"
      );
    }
  });

  test("home page features the real top three, linking to their pages", async ({ page }) => {
    await page.goto("/");
    const featured = page.getByTestId("featured-characters").locator("li");
    await expect(featured).toHaveCount(3);
    // Same rows as the top of the API board (retried: other tests complete characters).
    await expect
      .poll(async () => {
        await page.reload();
        await settled(page);
        const hrefs = await featured
          .locator("a")
          .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
        const top = (await boardEntries(page.request, "all")).slice(0, 3);
        return JSON.stringify(hrefs) === JSON.stringify(top.map((e) => `/characters/${e.id}`));
      })
      .toBe(true);
    await featured.first().locator("a").click();
    await expect(page).toHaveURL(/\/characters\/[0-9a-z]{12}$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("responsive and accessible", () => {
  // One test per width (like a11y.spec.ts), so each stays small and runs in parallel.
  for (const width of viewportWidths) {
    test(`character page and leaderboards at ${width}px: no overflow, no serious axe issues`, async ({
      page,
      baseURL,
    }) => {
      const c = await completeViaApi(baseURL!);
      await page.setViewportSize({ width, height: 900 });
      for (const path of [`/characters/${c.id}`, "/leaderboards", "/leaderboards/villains"]) {
        await page.goto(path);
        await settled(page);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(overflow, path).toBeLessThanOrEqual(0);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        const serious = results.violations.filter((v) =>
          ["serious", "critical"].includes(v.impact!)
        );
        expect(
          serious.map((v) => v.id),
          path
        ).toEqual([]);
      }
    });
  }
});
