import { expect, test } from "@playwright/test";
import jsQR from "jsqr";
import { PNG } from "pngjs";

/**
 * Voluntary UPI support: the QR code shown in the real browser decodes to the intended
 * payment intent, the UPI ID is visible and copyable, and nothing claims a payment.
 * No payment is ever initiated.
 */

const EXPECTED = "upi://pay?pa=geetesh@axis&cu=INR";
const enabled = process.env.DONATIONS_ENABLED !== "false";

test.skip(!enabled, "donations switched off in this build");

test("the refund page QR decodes to the UPI intent for geetesh@axis", async ({ page }) => {
  await page.goto("/refund-policy");
  const qr = page.getByTestId("upi-qr");
  await expect(qr).toBeVisible();
  const png = PNG.sync.read(await qr.screenshot());
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  expect(decoded?.data).toBe(EXPECTED);
  await expect(page.getByTestId("upi-id")).toHaveText("geetesh@axis");
  await expect(page.getByRole("link", { name: "Open in a UPI app" })).toHaveAttribute(
    "href",
    EXPECTED
  );
  await expect(page.locator("body")).not.toContainText(
    /payment (successful|received)|thank you for (your )?(payment|donation)/i
  );
});

test("copying the UPI ID puts exactly the VPA on the clipboard", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "clipboard permissions are Chromium-only in Playwright");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/refund-policy");
  await page.getByRole("button", { name: "Copy UPI ID" }).click();
  await expect(page.getByRole("status").filter({ hasText: "UPI ID copied." })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("geetesh@axis");
});

test("the support box fits a 320 px phone without horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/refund-policy#support");
  await expect(page.getByTestId("upi-qr")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
