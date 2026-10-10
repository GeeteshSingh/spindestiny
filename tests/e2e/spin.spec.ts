import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { hashIdempotencyKey } from "@/lib/sessions/crypto";
import { committedCharacter, countSessionsByKeyHash } from "./db";
import { viewportWidths } from "./routes";

/**
 * Phase 4 Amendment A: the one-click automated roulette against the real API and a
 * disposable database. NOT RUN in the amendment (browser testing is manual unless
 * approved); update notes in docs/TEST_REPORT.md.
 *
 * Alignment is random (Antihero 20%), so journeys answer the Antihero choice when it
 * appears.
 */

const REVEAL_ORDER = [
  "strength",
  "speed",
  "intelligence",
  "durability",
  "stamina",
  "luck",
  "power",
  "ability",
  "weapon",
  "companion",
  "alignment",
] as const;
type Db = Awaited<ReturnType<typeof committedCharacter>>;

const optionLabel = (wheel: string, id: string) =>
  rulesV2.traitWheels.find((w) => w.id === wheel)!.options.find((o) => o.id === id)!.label;

/** What the UI must show for a wheel, derived from the committed database row. */
function expected(db: Db, wheel: string): string {
  if (wheel === "alignment") return db.alignment.charAt(0) + db.alignment.slice(1).toLowerCase();
  if (["power", "ability", "weapon", "companion"].includes(wheel)) {
    return optionLabel(wheel, db[`${wheel}Id` as "powerId"]);
  }
  return String(db[wheel]);
}

const card = (page: Page, id: string) => page.locator(`[data-wheel="${id}"]`);
const spin = (page: Page) => page.getByRole("button", { name: "Spin Your Destiny" });

async function revealedText(page: Page, id: string) {
  await expect(card(page, id)).toHaveAttribute("data-status", "revealed", { timeout: 15_000 });
  return (await card(page, id).getByTestId("wheel-result").locator("p").first().innerText()).trim();
}

/** Waits for the end of the sequence, answering the Antihero choice if it appears. */
async function finish(page: Page) {
  const done = page.getByTestId("completed-character");
  const choice = page.getByTestId("antihero-choice");
  await expect(done.or(choice)).toBeVisible({ timeout: 90_000 });
  if (await choice.isVisible()) await choice.getByRole("button", { name: "Save Mankind" }).click();
  await expect(done).toBeVisible();
}

test.describe("one click", () => {
  test.use({ reducedMotion: "reduce" });
  test.setTimeout(120_000);

  test("reveals all 11 in order, alignment last, matching the database, with reactions", async ({
    page,
    context,
  }) => {
    const order: string[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/api/sessions/current/reveals")) order.push(r.postDataJSON().wheel);
    });
    await page.goto("/spin");
    await spin(page).click();
    await finish(page);
    expect(order).toEqual([...REVEAL_ORDER]);
    const db = await committedCharacter(context);
    expect(db.rulesVersion).toBe(2);
    for (const id of REVEAL_ORDER) {
      expect(await revealedText(page, id)).toBe(expected(db, id));
      // A reaction line follows the value.
      expect(await card(page, id).getByTestId("wheel-result").locator("p").count()).toBeGreaterThan(
        1
      );
    }
    await expect(page.getByTestId("announcer")).toContainText(`Character complete: ${db.name}.`);
  });

  test("a double click creates one session; a lost start response replays it", async ({
    page,
    context,
  }) => {
    const keys: string[] = [];
    let first = true;
    await page.route("**/api/sessions", async (route) => {
      keys.push(route.request().headers()["idempotency-key"]!);
      if (first) {
        first = false;
        await route.fetch(); // committed…
        await context.clearCookies(); // …but the response (and its cookie) is lost
        await route.abort("failed");
        return;
      }
      await route.continue();
    });
    await page.goto("/spin");
    await spin(page).dblclick();
    await expect(card(page, "strength")).toHaveAttribute("data-status", /pending|revealed/, {
      timeout: 15_000,
    });
    expect(new Set(keys).size).toBe(1);
    expect(await countSessionsByKeyHash(hashIdempotencyKey(keys[0]!))).toBe(1);
  });
});

test.describe("controls", () => {
  test.use({ reducedMotion: "reduce" });
  test.setTimeout(120_000);

  test("Pause stops the sequence; refresh resumes with the same results and needs Continue", async ({
    page,
    context,
  }) => {
    await page.goto("/spin");
    await spin(page).click();
    await revealedText(page, "speed");
    await page.getByRole("button", { name: "Pause" }).click();
    const revealed = await page.locator('[data-status="revealed"]').count();
    await page.waitForTimeout(4000);
    expect(await page.locator('[data-status="revealed"]').count()).toBe(revealed);

    const before = await revealedText(page, "strength");
    await page.reload();
    expect(await revealedText(page, "strength")).toBe(before);
    await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
    await page.waitForTimeout(3000);
    expect(await page.locator('[data-status="revealed"]').count()).toBe(revealed);

    await page.getByRole("button", { name: "Continue" }).click();
    await finish(page);
    const db = await committedCharacter(context);
    expect(await revealedText(page, "strength")).toBe(expected(db, "strength"));
  });

  test("Skip to the end reveals the rest at once", async ({ page }) => {
    await page.goto("/spin");
    await spin(page).click();
    await revealedText(page, "strength");
    await page.getByRole("button", { name: "Skip to the end" }).click();
    await finish(page);
    await expect(page.locator('[data-status="revealed"]')).toHaveCount(11);
  });

  test("a failed reveal pauses with an error and no result; Continue retries", async ({ page }) => {
    let failed = false;
    await page.route("**/api/sessions/current/reveals", (route) => {
      if (!failed && route.request().postDataJSON().wheel === "speed") {
        failed = true;
        return route.fulfill({ status: 400, body: '{"error":{"code":"invalid_request"}}' });
      }
      return route.continue();
    });
    await page.goto("/spin");
    await spin(page).click();
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 15_000 });
    await expect(card(page, "speed")).toHaveAttribute("data-status", "failed");
    await expect(card(page, "speed").getByTestId("wheel-result")).toHaveCount(0);
    await page.getByRole("button", { name: "Continue" }).click();
    await finish(page);
  });
});

test.describe("motion, keyboard and sharing", () => {
  test.setTimeout(150_000);

  test("animated: each reel lands on the stored value", async ({ page, context }) => {
    await page.goto("/spin");
    await spin(page).click();
    const reel = page.getByTestId("reel");
    await expect(reel).toBeVisible({ timeout: 15_000 });
    const last = await reel.locator("li").last().innerText();
    await revealedText(page, "strength");
    expect(last).toBe(expected(await committedCharacter(context), "strength"));
    await page.getByRole("button", { name: "Skip to the end" }).click();
    await finish(page);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("no keyframe animation and no reel; results still announced", async ({ page }) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __anims: string[]; __reels: number };
        w.__anims = [];
        w.__reels = 0;
        document.addEventListener("animationstart", (e) => w.__anims.push(e.animationName), true);
        new MutationObserver(() => {
          if (document.querySelector("[data-testid=reel]")) w.__reels++;
        }).observe(document, { childList: true, subtree: true });
      });
      await page.goto("/spin");
      await spin(page).click();
      const strength = await revealedText(page, "strength");
      await expect(page.getByTestId("announcer")).toContainText(`Strength: ${strength}.`);
      await page.getByRole("button", { name: "Skip to the end" }).click();
      await finish(page);
      const { anims, reels } = await page.evaluate(() => {
        const w = window as unknown as { __anims: string[]; __reels: number };
        return { anims: w.__anims, reels: w.__reels };
      });
      expect(anims).toEqual([]);
      expect(reels).toBe(0);
    });

    test("keyboard only: start, pause, continue, choose; card focused and shareable", async ({
      page,
      context,
    }) => {
      await page.goto("/spin");
      await spin(page).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("button", { name: "Pause" })).toBeFocused({ timeout: 10_000 });
      await page.keyboard.press("Enter");
      await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
      await page.getByRole("button", { name: "Continue" }).focus();
      await page.keyboard.press("Enter");
      const done = page.getByTestId("completed-character");
      const choice = page.getByTestId("antihero-choice");
      await expect(done.or(choice)).toBeVisible({ timeout: 90_000 });
      if (await choice.isVisible()) {
        await expect(choice.getByRole("heading")).toBeFocused();
        await page.keyboard.press("Tab");
        await page.keyboard.press("Enter"); // Save Mankind
      }
      const db = await committedCharacter(context);
      await expect(done.getByRole("heading", { name: db.name })).toBeFocused();
    });

    test("shares the canonical URL", async ({ page, context }) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __shared: { url: string }[] };
        w.__shared = [];
        Object.defineProperty(navigator, "share", {
          value: async (data: { url: string }) => void w.__shared.push(data),
          configurable: true,
        });
      });
      await page.goto("/spin");
      await spin(page).click();
      await page.getByRole("button", { name: "Skip to the end" }).click();
      await finish(page);
      await page.getByRole("button", { name: "Share character" }).click();
      const db = await committedCharacter(context);
      const shared = await page.evaluate(
        () => (window as unknown as { __shared: { url: string }[] }).__shared
      );
      expect(shared[0]!.url).toBe(new URL(`/characters/${db.id}`, page.url()).toString());
    });

    test("no horizontal overflow and no serious axe issues, mid-sequence and completed", async ({
      page,
    }) => {
      const scan = async () =>
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .analyze()
        ).violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => v.id);
      const overflow = async () => {
        const offenders: string[] = [];
        for (const width of viewportWidths) {
          await page.setViewportSize({ width, height: 900 });
          const sw = await page.evaluate(() => document.documentElement.scrollWidth);
          if (sw > width) offenders.push(`${width}: ${sw}`);
        }
        return offenders;
      };
      await page.goto("/spin");
      await spin(page).click();
      await revealedText(page, "strength");
      await page.getByRole("button", { name: "Pause" }).click();
      expect(await overflow()).toEqual([]);
      expect(await scan()).toEqual([]);
      await page.getByRole("button", { name: "Skip to the end" }).click();
      await finish(page);
      expect(await overflow()).toEqual([]);
      expect(await scan()).toEqual([]);
    });
  });
});
