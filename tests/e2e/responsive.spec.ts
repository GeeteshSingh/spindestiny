import { expect, test } from "@playwright/test";
import { pageRoutes, viewportWidths } from "./routes";

for (const width of viewportWidths) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const offenders: string[] = [];
    for (const route of pageRoutes) {
      await page.goto(route);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      if (scrollWidth > width) offenders.push(`${route} (${scrollWidth}px)`);
    }
    expect(offenders).toEqual([]);
  });
}

test("text enlarged to 200% at 640px does not cause horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 900 });
  const offenders: string[] = [];
  for (const route of pageRoutes) {
    await page.goto(route);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 640) {
      const culprits = await page.evaluate(() =>
        [...document.querySelectorAll("body *")]
          .filter((el) => el.getBoundingClientRect().right > 641)
          .slice(-3)
          .map(
            (el) => `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}"`
          )
      );
      offenders.push(`${route} (${sw}px): ${culprits.join("; ")}`);
    }
  }
  expect(offenders).toEqual([]);
});
