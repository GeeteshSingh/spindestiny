import { expect, test } from "@playwright/test";

test("mobile menu opens, moves through links by keyboard, closes on Escape", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Open menu" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(page.getByRole("button", { name: "Close menu" })).toHaveAttribute(
    "aria-expanded",
    "true"
  );
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Leaderboards" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute(
    "aria-expanded",
    "false"
  );
});

test("mobile menu closes after navigating", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "How it works" })
    .click();
  await expect(page).toHaveURL(/\/how-it-works$/);
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute(
    "aria-expanded",
    "false"
  );
});

test("skip link is the first focusable element and moves focus to main", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("leaderboard tabs mark the current view", async ({ page }) => {
  await page.goto("/leaderboards/villains");
  const tabs = page.getByRole("navigation", { name: "Leaderboard views" });
  await expect(tabs.getByRole("link", { name: "Villains" })).toHaveAttribute(
    "aria-current",
    "page"
  );
  await expect(tabs.getByRole("link", { name: "Heroes" })).not.toHaveAttribute(
    "aria-current",
    "page"
  );
});

test("spin controls stay disabled until a session is started", async ({ page }) => {
  // Replaces the Phase 1 "spinning isn't open yet" check: spinning now works, so the
  // stronger assertion is that wheels can't be used before a server session exists.
  await page.goto("/spin");
  const buttons = page.getByRole("button", { name: /^Spin / });
  await expect(buttons).toHaveCount(11);
  for (const b of await buttons.all()) await expect(b).toBeDisabled();
  await page.getByRole("button", { name: "Start a new character" }).click();
  for (const b of await buttons.all()) await expect(b).toBeEnabled();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("hero wheel does not animate", async ({ page }) => {
    await page.goto("/");
    const animation = await page
      .locator("main svg.size-full")
      .first()
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(animation).toBe("none");
  });
});

test("hero wheel drifts when motion is allowed", async ({ page }) => {
  await page.goto("/");
  const animation = await page
    .locator("main svg.size-full")
    .first()
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(animation).toBe("wheel-drift");
});
