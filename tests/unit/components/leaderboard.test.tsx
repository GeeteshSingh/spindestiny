import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LeaderboardList } from "@/components/leaderboard/leaderboard-list";
import { decodeCursor, encodeCursor } from "@/lib/leaderboard/cursor";
import { entry } from "../../helpers/public-fixtures";

const data = vi.hoisted(() => ({
  getLeaderboardPage: vi.fn(),
  getLeaderboardPowerMeasure: vi.fn(),
  logPageError: vi.fn(),
}));
vi.mock("@/lib/server/public-data", () => data);

const { BoardTabs, LeaderboardBody, LeaderboardSkeleton, parseCursorParam } =
  await import("@/app/leaderboards/leaderboard-view");

const cursor = encodeCursor({ score: 300, createdAtMs: 1_791_000_000_000, id: "0000000000aa" });

async function renderView(
  board: "all" | "heroes" | "villains",
  params: Record<string, string | string[]> = {}
) {
  render(<>{await LeaderboardBody({ board, searchParams: Promise.resolve(params) })}</>);
}

beforeEach(() => {
  data.getLeaderboardPage.mockReset();
  data.logPageError.mockReset();
});

describe("LeaderboardList", () => {
  it("renders entries in server order with rank, name link, alignment, rarity, score and date", () => {
    const entries = [entry(1), entry(2, { rarity: "legendary" }), entry(3)];
    render(<LeaderboardList entries={entries} />);
    const items = within(screen.getByTestId("leaderboard-entries")).getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("data-character-id"))).toEqual(
      entries.map((e) => e.id)
    );
    const second = within(items[1]!);
    expect(second.getByText("Rank", { exact: false }).closest("p")).toHaveTextContent("Rank 2");
    expect(second.getByRole("link", { name: "Character Number 2" })).toHaveAttribute(
      "href",
      `/characters/${entries[1]!.id}`
    );
    expect(second.getByText("Villain")).toBeInTheDocument();
    expect(second.getByText("Legendary")).toBeInTheDocument();
    expect(second.getByText("498")).toBeInTheDocument();
    // UTC date even though the timestamp is late in the day.
    expect(second.getByText("10 Oct 2026").closest("time")).toHaveAttribute(
      "datetime",
      "2026-10-10T23:30:00.000Z"
    );
  });
});

describe("parseCursorParam", () => {
  it("accepts a well-formed cursor, treats absence as the first page and rejects the rest", () => {
    expect(parseCursorParam(undefined)).toBeNull();
    expect(parseCursorParam(cursor)).toEqual(decodeCursor(cursor));
    for (const bad of [
      "",
      "%%%",
      "abc",
      encodeCursor({ score: 1, createdAtMs: 0, id: "x" }),
      [cursor, cursor],
    ]) {
      expect(parseCursorParam(bad as string)).toBe("invalid");
    }
  });
});

describe("LeaderboardBody", () => {
  it("passes the board and a null cursor for the first page, page size 25 by default", async () => {
    data.getLeaderboardPage.mockResolvedValue({ entries: [entry(1)], next: null });
    await renderView("heroes");
    expect(data.getLeaderboardPage).toHaveBeenCalledWith("heroes", null);
  });

  it("shows the board's empty state on an empty first page", async () => {
    data.getLeaderboardPage.mockResolvedValue({ entries: [], next: null });
    await renderView("villains");
    expect(screen.getByText("No villains have been ranked yet.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Next page" })).not.toBeInTheDocument();
  });

  it("links to the next page with the server's cursor", async () => {
    const next = { score: 400, createdAtMs: 1_791_000_000_000, id: "0000000000zz" };
    data.getLeaderboardPage.mockResolvedValue({ entries: [entry(1), entry(2)], next });
    await renderView("all");
    const link = screen.getByRole("link", { name: "Next page" });
    expect(link).toHaveAttribute("href", `/leaderboards?cursor=${encodeCursor(next)}`);
    expect(link).toHaveAttribute("rel", "next");
    expect(screen.queryByRole("link", { name: "Back to the top" })).not.toBeInTheDocument();
  });

  it("decodes the cursor and marks the end of the list on the last page", async () => {
    data.getLeaderboardPage.mockResolvedValue({ entries: [entry(26)], next: null });
    await renderView("heroes", { cursor });
    expect(data.getLeaderboardPage).toHaveBeenCalledWith("heroes", decodeCursor(cursor));
    expect(screen.getByText("You've reached the end of the leaderboard.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the top" })).toHaveAttribute(
      "href",
      "/leaderboards/heroes"
    );
    expect(screen.queryByRole("link", { name: "Next page" })).not.toBeInTheDocument();
  });

  it("says there is nothing more when a cursor page is empty", async () => {
    data.getLeaderboardPage.mockResolvedValue({ entries: [], next: null });
    await renderView("all", { cursor });
    expect(screen.getByText("There are no more characters after this point.")).toBeInTheDocument();
  });

  it.each([
    ["malformed", "%%%"],
    ["repeated", [cursor, cursor]],
  ])("rejects a %s cursor without querying", async (_name, value) => {
    await renderView("all", { cursor: value });
    expect(data.getLeaderboardPage).not.toHaveBeenCalled();
    expect(screen.getByText("This page link isn't valid")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the top of the leaderboard" })).toHaveAttribute(
      "href",
      "/leaderboards"
    );
  });

  it("shows a retryable error without internal details when the query fails", async () => {
    data.getLeaderboardPage.mockRejectedValue(new Error('relation "Character" does not exist'));
    await renderView("villains");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("The leaderboard couldn't be loaded");
    expect(alert).not.toHaveTextContent("relation");
    expect(within(alert).getByRole("link", { name: "Try again" })).toHaveAttribute(
      "href",
      "/leaderboards/villains"
    );
    expect(data.logPageError).toHaveBeenCalledWith("leaderboard:villains", expect.any(Error));
  });
});

describe("BoardTabs and loading state", () => {
  it("marks the current board tab", () => {
    render(<BoardTabs board="heroes" />);
    expect(screen.getByRole("link", { name: "Heroes" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "All characters" })).not.toHaveAttribute(
      "aria-current"
    );
    expect(screen.getByRole("link", { name: "Villains" })).toHaveAttribute(
      "href",
      "/leaderboards/villains"
    );
  });

  it("announces loading while rows stream", () => {
    render(<LeaderboardSkeleton />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading leaderboard…");
  });
});
