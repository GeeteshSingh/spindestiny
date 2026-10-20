import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { ArenaStage } from "@/components/arena/arena-stage";
import type { BattleApi } from "@/lib/client/battle-api";
import type { PublicCharacter } from "@/lib/characters/public-view";
import { publicCharacter } from "../../helpers/public-fixtures";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn(), refresh: vi.fn() }),
}));

const heroChar: PublicCharacter = {
  ...publicCharacter,
  id: "000000000001",
  name: "Captain Ashveil",
  alignment: "hero",
  playerName: "Sun Chaser",
};

const villainChar: PublicCharacter = {
  ...publicCharacter,
  id: "000000000002",
  name: "Magister Sorrel",
  alignment: "villain",
  playerName: "Night Owl",
};

function createMockApi(overrides: Partial<BattleApi> = {}): BattleApi {
  return {
    listEligibleCharacters: vi.fn(async (alignment) => ({
      ok: true as const,
      data: {
        characters: alignment === "HERO" ? [heroChar] : [villainChar],
        nextCursor: null,
      },
    })),
    createBattle: vi.fn(async () => ({
      ok: true as const,
      data: {
        battleId: "000000000099",
        combatStatus: "COMPLETED" as const,
        rulesVersion: "battle-v1",
        winner: { characterId: "000000000001", side: "HERO" as const, victoryReason: "KO" as const },
        roundCount: 4,
        eventCount: 9,
        narrationStatus: "PENDING" as const,
        shareUrl: "/battles/000000000099",
        createdAt: "2026-10-20T12:00:00.000Z",
      },
    })),
    getBattle: vi.fn(),
    ...overrides,
  };
}

describe("ArenaStage Component", () => {
  beforeEach(() => {
    mockPush.mockReset();
  });

  it("renders empty slots for Hero and Villain initially and disables Launch button", () => {
    const api = createMockApi();
    render(<ArenaStage api={api} />);

    expect(screen.getByText("Select a Hero")).toBeInTheDocument();
    expect(screen.getByText("Select a Villain")).toBeInTheDocument();

    const launchBtn = screen.getByRole("button", { name: /Engage in Battle/i });
    expect(launchBtn).toBeDisabled();
    expect(screen.getByText(/Select both a Hero and a Villain to enter combat/i)).toBeInTheDocument();
  });

  it("opens modal, selects a Hero, and populates the Hero slot", async () => {
    const api = createMockApi();
    render(<ArenaStage api={api} />);

    const chooseHeroBtn = screen.getByRole("button", { name: "Choose Hero" });
    fireEvent.click(chooseHeroBtn);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Choose a Hero" })).toBeInTheDocument();

    const selectBtn = await screen.findByRole("button", { name: /Select/i });
    fireEvent.click(selectBtn);

    // Modal closes and slot updates
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: "Captain Ashveil" })).toBeInTheDocument();
    expect(screen.getByText("Spun by Sun Chaser")).toBeInTheDocument();
  });

  it("enables Launch button when both fighters are selected, submits duel, and navigates", async () => {
    const api = createMockApi();
    render(<ArenaStage api={api} initialHero={heroChar} initialVillain={villainChar} />);

    expect(screen.getByRole("heading", { name: "Captain Ashveil" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Magister Sorrel" })).toBeInTheDocument();

    const launchBtn = screen.getByRole("button", { name: /Engage in Battle/i });
    expect(launchBtn).not.toBeDisabled();

    fireEvent.click(launchBtn);

    await waitFor(() => {
      expect(api.createBattle).toHaveBeenCalledWith(
        "000000000001",
        "000000000002",
        expect.any(String)
      );
      expect(mockPush).toHaveBeenCalledWith("/battles/000000000099");
    });
  });

  it("displays error message when battle creation fails", async () => {
    const api = createMockApi({
      createBattle: vi.fn(async () => ({
        ok: false as const,
        error: { kind: "conflict" as const, retryable: false, message: "Concurrent battle conflict" },
      })),
    });
    render(<ArenaStage api={api} initialHero={heroChar} initialVillain={villainChar} />);

    const launchBtn = screen.getByRole("button", { name: /Engage in Battle/i });
    fireEvent.click(launchBtn);

    expect(await screen.findByRole("alert")).toHaveTextContent("Concurrent battle conflict");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("allows clearing selected fighters", () => {
    const api = createMockApi();
    render(<ArenaStage api={api} initialHero={heroChar} initialVillain={villainChar} />);

    expect(screen.getByRole("heading", { name: "Captain Ashveil" })).toBeInTheDocument();
    const removeHeroBtn = screen.getByRole("button", { name: "Remove Hero" });
    fireEvent.click(removeHeroBtn);

    expect(screen.queryByRole("heading", { name: "Captain Ashveil" })).not.toBeInTheDocument();
    expect(screen.getByText("Select a Hero")).toBeInTheDocument();
  });
});
