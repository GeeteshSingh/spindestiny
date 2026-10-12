import { expect, test } from "@playwright/test";

// A first visit: nothing remembered on this device.
test.use({ storageState: { cookies: [], origins: [] } });

test("a display name is required before the first spin and is shown with the character", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/spin");
  const field = page.getByLabel("Your display name");
  await expect(field).toHaveValue("");

  await page.getByRole("button", { name: "Spin Your Destiny" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Enter a display name" })).toBeVisible();
  await expect(field).toBeFocused();
  await expect(page.getByRole("button", { name: "Pause" })).toHaveCount(0);

  await field.fill("Admin");
  await field.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "isn't allowed" })).toBeVisible();

  await field.fill("Lantern Bearer");
  await field.press("Enter");
  await page.getByRole("button", { name: "Skip to the end" }).click();
  const choice = page.getByTestId("antihero-choice");
  const done = page.getByTestId("completed-character");
  await expect(done.or(choice)).toBeVisible({ timeout: 30_000 });
  if (await choice.isVisible()) await choice.getByRole("button", { name: "Save Mankind" }).click();
  await expect(done.getByTestId("player-name")).toHaveText("Spun by Lantern Bearer");

  // Remembered on this device for next time.
  await page.reload();
  expect(await page.evaluate(() => localStorage.getItem("sd-player-name"))).toBe("Lantern Bearer");
});
