export const siteConfig = {
  name: "SpinDestiny",
  description:
    "A free fantasy character generator. Spin eleven wheels, find out whether fate made you a hero, a villain or an antihero, and share what you get.",
  /** Minimum age to use the site (operator decision, 2026-10-11). */
  minimumAge: 13,
  /**
   * The operator's UPI ID for optional, voluntary support (operator decision, 2026-10-11).
   * Overridden by UPI_ID; switched off with DONATIONS_ENABLED=false.
   */
  donationUpiId: "geetesh@axis",
  /**
   * The person behind SpinDestiny (owner-confirmed, 2026-10-12). The name can be overridden
   * by OPERATOR_NAME. The GitHub URL is the owner's public profile; the SpinDestiny
   * repository is private, so it is never linked. The background paraphrases the owner's
   * own public GitHub bio. No email, LinkedIn or other profile is published until confirmed.
   */
  operator: {
    name: "Geetesh Singh",
    githubUrl: "https://github.com/GeeteshSingh",
    background: "a data engineer and web developer with an interest in DevOps and cybersecurity",
  },
} as const;

export type NavLink = { href: string; label: string };

export const primaryNav: NavLink[] = [
  { href: "/spin", label: "Spin" },
  { href: "/arena", label: "Arena" },
  { href: "/leaderboards", label: "Leaderboards" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/about", label: "About" },
];

export const footerNav: { title: string; links: NavLink[] }[] = [
  {
    title: "Play",
    links: [
      { href: "/spin", label: "Create a character" },
      { href: "/arena", label: "Battle arena" },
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
