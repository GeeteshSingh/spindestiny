export const siteConfig = {
  name: "SpinDestiny",
  description:
    "A free fantasy character generator. Spin the wheels, discover whether you become a hero or a villain, and share what you get.",
} as const;

export type NavLink = { href: string; label: string };

export const primaryNav: NavLink[] = [
  { href: "/spin", label: "Spin" },
  { href: "/leaderboards", label: "Leaderboards" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/about", label: "About" },
];

export const footerNav: { title: string; links: NavLink[] }[] = [
  {
    title: "Play",
    links: [
      { href: "/spin", label: "Create a character" },
      { href: "/leaderboards", label: "All characters" },
      { href: "/leaderboards/heroes", label: "Hero leaderboard" },
      { href: "/leaderboards/villains", label: "Villain leaderboard" },
      { href: "/how-it-works", label: "How it works" },
    ],
  },
  {
    title: "Project",
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
      { href: "/accessibility", label: "Accessibility" },
      { href: "/account", label: "Your data" },
    ],
  },
  {
    title: "Policies",
    links: [
      { href: "/privacy-policy", label: "Privacy policy" },
      { href: "/terms", label: "Terms" },
      { href: "/cookie-policy", label: "Cookie policy" },
      { href: "/privacy-choices", label: "Privacy choices" },
      { href: "/refund-policy", label: "Refunds and donations" },
    ],
  },
];
