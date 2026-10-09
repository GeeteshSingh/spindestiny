/** Every page route that must render with real content in Phase 1. */
export const pageRoutes = [
  "/",
  "/spin",
  "/characters/demo",
  "/leaderboards",
  "/leaderboards/heroes",
  "/leaderboards/villains",
  "/how-it-works",
  "/about",
  "/contact",
  "/privacy-policy",
  "/terms",
  "/cookie-policy",
  "/refund-policy",
  "/accessibility",
  "/account",
  "/admin",
] as const;

export const viewportWidths = [320, 375, 390, 768, 1024, 1440] as const;
