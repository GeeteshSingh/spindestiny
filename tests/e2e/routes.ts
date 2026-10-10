/** Every static page route that must render with real content. Character pages: public.spec.ts. */
export const pageRoutes = [
  "/",
  "/spin",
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
  "/privacy-choices",
  "/account",
  "/admin",
] as const;

export const viewportWidths = [320, 375, 390, 768, 1024, 1440] as const;
