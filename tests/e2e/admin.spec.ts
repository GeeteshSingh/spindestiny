import { randomUUID } from "node:crypto";
import { expect, request, test } from "@playwright/test";

/**
 * Phase 6 gate: unauthenticated /admin redirects to sign-in; login → moderate → verify
 * leaderboard. NOT RUN (browser testing is manual unless approved). Requires an admin
 * seeded in the e2e database with E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD.
 */

const email = process.env.E2E_ADMIN_EMAIL;
const password = process.env.E2E_ADMIN_PASSWORD;

test("unauthenticated /admin redirects to the sign-in page", async ({ page }) => {
  for (const path of ["/admin", "/admin/characters", "/admin/audit"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Moderator sign-in");
  }
});

test("admin APIs refuse unauthenticated requests", async ({ request: api }) => {
  const res = await api.post("/api/admin/characters/zzzzzzzzzzzz/visibility", {
    data: { hidden: true },
  });
  expect(res.status()).toBe(401);
});

test("login → hide a character → it leaves the leaderboard → restore", async ({
  page,
  baseURL,
}) => {
  test.skip(!email || !password, "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");
  // A completed character via the public API.
  const ctx = await request.newContext({ baseURL });
  await ctx.post("/api/sessions", {
    headers: { "idempotency-key": randomUUID() },
    data: { playerName: "E2E Player" },
  });
  const done = await (await ctx.post("/api/sessions/current/complete")).json();
  let character = done.session.character;
  if (!character) {
    const chosen = await (
      await ctx.post("/api/sessions/current/antihero-path", { data: { path: "save" } })
    ).json();
    character = chosen.session.character;
  }
  await ctx.dispose();

  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto(`/admin/characters?q=${character.id}`);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: `Hide ${character.name}` }).click();
  await expect(page.getByRole("button", { name: `Restore ${character.name}` })).toBeVisible();

  const board = await (await page.request.get("/api/leaderboards?limit=50")).json();
  expect(board.entries.some((e: { id: string }) => e.id === character.id)).toBe(false);
  expect((await page.request.get(`/api/characters/${character.id}`)).status()).toBe(404);

  await page.goto("/admin/audit");
  await expect(page.getByText("character.hide").first()).toBeVisible();

  await page.goto(`/admin/characters?q=${character.id}`);
  await page.getByRole("button", { name: `Restore ${character.name}` }).click();
  await expect(page.getByRole("button", { name: `Hide ${character.name}` })).toBeVisible();
  expect((await page.request.get(`/api/characters/${character.id}`)).status()).toBe(200);
});
