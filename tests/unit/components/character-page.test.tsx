import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { entry, publicCharacter } from "../../helpers/public-fixtures";

const data = vi.hoisted(() => ({
  getPublicCharacter: vi.fn(),
  getCharacterRanks: vi.fn(),
  getLeaderboardPage: vi.fn(),
  publicOrigin: vi.fn(),
  logPageError: vi.fn(),
}));
vi.mock("@/lib/server/public-data", () => data);

const nav = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("next/navigation", () => nav);
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

const { default: CharacterPage, generateMetadata } = await import("@/app/characters/[id]/page");
const { default: CharacterLayout } = await import("@/app/characters/[id]/layout");
const { FeaturedCharacters } = await import("@/components/leaderboard/featured-characters");

const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  for (const fn of Object.values(data)) fn.mockReset();
  nav.notFound.mockClear();
  data.publicOrigin.mockResolvedValue("https://spindestiny.example");
  data.getCharacterRanks.mockResolvedValue({ all: 7, side: 3 });
});

afterEach(() => vi.unstubAllEnvs());

describe("/characters/[id] layout", () => {
  it("answers 404 for ids that aren't public", async () => {
    data.getPublicCharacter.mockResolvedValue(null);
    await expect(
      CharacterLayout({ children: <p>child</p>, ...params("zzzzzzzzzzzz") })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(data.getPublicCharacter).toHaveBeenCalledWith("zzzzzzzzzzzz");
  });

  it("renders the page for a public character", async () => {
    data.getPublicCharacter.mockResolvedValue(publicCharacter);
    const out = await CharacterLayout({ children: <p>child</p>, ...params(publicCharacter.id) });
    render(<>{out}</>);
    expect(screen.getByText("child")).toBeInTheDocument();
  });
});

describe("/characters/[id] page", () => {
  it("renders the server's character with every public detail", async () => {
    data.getPublicCharacter.mockResolvedValue(publicCharacter);
    render(await CharacterPage(params(publicCharacter.id)));

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(publicCharacter.name);
    expect(screen.getByText("Villain")).toBeInTheDocument();
    expect(screen.getByText("Uncommon")).toBeInTheDocument();
    expect(screen.getByText("349")).toBeInTheDocument();
    for (const [label, value] of [
      ["Strength", "61"],
      ["Intelligence", "88"],
      ["Luck", "51"],
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    for (const trait of ["Ember touch", "Night sight", "Rusty dagger", "Grumpy cat"]) {
      expect(screen.getByText(trait)).toBeInTheDocument();
    }
    const facts = within(screen.getByTestId("character-facts"));
    expect(facts.getByText("10 Oct 2026").closest("time")).toHaveAttribute(
      "datetime",
      publicCharacter.createdAt
    );
    expect(facts.getByRole("link", { name: "Rank 7" })).toHaveAttribute("href", "/leaderboards");
    expect(facts.getByRole("link", { name: "Rank 3" })).toHaveAttribute(
      "href",
      "/leaderboards/villains"
    );
    expect(screen.getByRole("button", { name: "Share character" })).toBeInTheDocument();
  });

  it("omits ranks that aren't available (e.g. an earlier season)", async () => {
    data.getPublicCharacter.mockResolvedValue({ ...publicCharacter, season: 0 });
    data.getCharacterRanks.mockResolvedValue({ all: null, side: null });
    render(await CharacterPage(params(publicCharacter.id)));
    expect(screen.queryByRole("link", { name: /^Rank \d/ })).not.toBeInTheDocument();
  });

  it("renders no session or internal fields", async () => {
    data.getPublicCharacter.mockResolvedValue({
      ...publicCharacter,
      // Even if a future change leaked these into the public object, the page must not print them.
      sessionId: "11111111-2222-3333-4444-555555555555",
      tokenHash: "deadbeef".repeat(8),
    });
    const { container } = render(await CharacterPage(params(publicCharacter.id)));
    const html = container.innerHTML;
    for (const secret of ["11111111-2222", "deadbeef", "sd_session", "optionId", "ember-touch"]) {
      expect(html).not.toContain(secret);
    }
  });

  it("calls notFound if the character disappears between layout and page", async () => {
    data.getPublicCharacter.mockResolvedValue(null);
    await expect(CharacterPage(params(publicCharacter.id))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("/characters/[id] metadata", () => {
  it("describes the requested character with a canonical URL and social tags", async () => {
    data.getPublicCharacter.mockResolvedValue(publicCharacter);
    const meta = await generateMetadata(params(publicCharacter.id));
    const url = `https://spindestiny.example/characters/${publicCharacter.id}`;
    expect(meta.title).toBe(publicCharacter.name);
    expect(meta.description).toBe(
      "Magister Sorrel the Riddle-Keeper is an uncommon villain from SpinDestiny with a final score of 349."
    );
    expect(meta.alternates?.canonical).toBe(url);
    expect(meta.openGraph).toMatchObject({ url, title: publicCharacter.name, type: "profile" });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("says nothing about ids that aren't public", async () => {
    data.getPublicCharacter.mockResolvedValue(null);
    const meta = await generateMetadata(params("zzzzzzzzzzzz"));
    expect(meta).toEqual({ robots: { index: false } });
  });
});

describe("FeaturedCharacters (home)", () => {
  it("shows the top three of the all-characters board", async () => {
    data.getLeaderboardPage.mockResolvedValue({
      entries: [entry(1), entry(2), entry(3)],
      next: null,
    });
    render(await FeaturedCharacters());
    expect(data.getLeaderboardPage).toHaveBeenCalledWith("all", null, 3);
    const items = within(screen.getByTestId("featured-characters")).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(within(items[0]!).getByRole("link", { name: "Character Number 1" })).toHaveAttribute(
      "href",
      `/characters/${entry(1).id}`
    );
  });

  it("shows an honest empty state when nothing is ranked", async () => {
    data.getLeaderboardPage.mockResolvedValue({ entries: [], next: null });
    render(await FeaturedCharacters());
    expect(screen.getByText("No characters have been completed yet.")).toBeInTheDocument();
  });

  it("degrades without details when the query fails", async () => {
    data.getLeaderboardPage.mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:5434"));
    const { container } = render(await FeaturedCharacters());
    expect(
      screen.getByText("Featured characters couldn't be loaded right now.")
    ).toBeInTheDocument();
    expect(container.innerHTML).not.toContain("ECONNREFUSED");
    expect(data.logPageError).toHaveBeenCalledWith("home:featured", expect.any(Error));
  });
});
