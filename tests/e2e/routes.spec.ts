import { expect, test } from "@playwright/test";
import { pageRoutes } from "./routes";

for (const route of pageRoutes) {
  test(`${route} renders with content and no console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
    page.on("pageerror", (err) => errors.push(err.message));

    const response = await page.goto(route);
    expect(response?.status()).toBe(200);

    await expect(page.locator("h1")).toHaveCount(1);
    const mainText = (await page.locator("main").innerText()).trim();
    expect(mainText.length).toBeGreaterThan(150);

    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
}

test("unknown character id returns 404 page", async ({ page }) => {
  const response = await page.goto("/characters/does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page doesn't exist");
});

test("unknown route returns 404 page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
});

test("site sets no cookies (cookie policy claim)", async ({ page, context }) => {
  for (const route of pageRoutes) await page.goto(route);
  expect(await context.cookies()).toEqual([]);
});

test("every internal link resolves", async ({ page, request }) => {
  const hrefs = new Set<string>();
  for (const route of pageRoutes) {
    await page.goto(route);
    for (const href of await page
      .locator("a[href^='/']")
      .evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
      hrefs.add(href.split("#")[0] || "/");
    }
  }
  for (const href of hrefs) {
    const res = await request.get(href);
    expect(res.status(), href).toBe(200);
  }
});

test("private pages are noindex", async ({ page }) => {
  for (const route of ["/admin", "/account", "/characters/demo"]) {
    await page.goto(route);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
});
