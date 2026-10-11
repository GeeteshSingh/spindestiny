import { expect, test } from "@playwright/test";

/**
 * Phase 10 scenarios 7–10 (consent, ad blocker, donation). NOT RUN in this batch (browser
 * restriction). They adapt to the build's configuration: with ads off (the default) there
 * is nothing to consent to; with UPI unset there is no donation action.
 */

const adsEnabled = process.env.NEXT_PUBLIC_ADS_ENABLED === "true";
// Donations are on by default (operator's UPI ID in site config) unless switched off.
const upiConfigured = process.env.DONATIONS_ENABLED !== "false";

async function finishCharacter(page: import("@playwright/test").Page) {
  await page.goto("/spin");
  await page.getByRole("button", { name: "Spin Your Destiny" }).click();
  await page.getByRole("button", { name: "Skip to the end" }).click();
  const done = page.getByTestId("completed-character");
  const choice = page.getByTestId("antihero-choice");
  await expect(done.or(choice)).toBeVisible({ timeout: 30_000 });
  if (await choice.isVisible()) await choice.getByRole("button", { name: "Save Mankind" }).click();
  await expect(done).toBeVisible();
}

test("with no optional categories: no banner, no consent cookie, honest preferences page", async ({
  page,
  context,
}) => {
  test.skip(adsEnabled, "ads are enabled in this build");
  await page.goto("/");
  await expect(page.getByTestId("consent-banner")).toHaveCount(0);
  await page.goto("/privacy-choices");
  await expect(page.getByTestId("no-optional-categories")).toBeVisible();
  expect((await context.cookies()).some((c) => c.name === "sd_consent")).toBe(false);
  const external = await page.evaluate(() =>
    [...document.scripts].map((s) => s.src).filter((src) => src && !src.startsWith(location.origin))
  );
  expect(external).toEqual([]);
});

test("declining non-essential cookies loads no ad script; changing preferences is respected", async ({
  page,
}) => {
  test.skip(!adsEnabled, "ads are disabled in this build");
  const adRequests: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(new URL(page.url() || "http://x").origin)) adRequests.push(r.url());
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Reject non-essential" }).click();
  await expect(page.getByTestId("consent-banner")).toHaveCount(0);
  await finishCharacter(page);
  await expect(page.getByTestId("ad-slot")).toHaveCount(0);
  expect(adRequests).toEqual([]);

  await page.goto("/privacy-choices");
  const box = page.getByRole("checkbox", { name: /Advertising/ });
  await expect(box).not.toBeChecked();
  await box.check();
  await page.getByRole("button", { name: "Save choices" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
});

test("an ad blocker doesn't break the game", async ({ page, context }) => {
  test.skip(!adsEnabled, "ads are disabled in this build");
  await context.route(/ads|doubleclick|googlesyndication/, (route) => route.abort());
  await page.goto("/privacy-choices");
  await page.getByRole("checkbox", { name: /Advertising/ }).check();
  await page.getByRole("button", { name: "Save choices" }).click();
  await finishCharacter(page);
  await expect(page.getByTestId("ad-slot")).toHaveCount(0, { timeout: 15_000 });
});

test("the donation action is a plain UPI link with a QR code, hidden when switched off", async ({
  page,
}) => {
  await finishCharacter(page);
  const section = page.getByTestId("support-section");
  if (!upiConfigured) {
    await expect(section).toHaveCount(0);
    return;
  }
  const link = section.getByRole("link", { name: "Open in a UPI app" });
  await expect(link).toHaveAttribute("href", /^upi:\/\/pay\?/);
  expect(await link.getAttribute("href")).not.toContain("am=");
  await expect(section.getByTestId("upi-qr")).toBeVisible();
});
