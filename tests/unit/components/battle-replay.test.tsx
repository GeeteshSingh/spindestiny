import { render, screen, fireEvent, act } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { BattleReplayView } from "@/components/battle/battle-replay-view";
import type { PublicBattleView } from "@/lib/battles/repository";
import { fighter, state } from "../../helpers/battle-fixtures";

const heroSnapshot = fighter("HERO", { name: "Captain Ashveil", playerName: "Player One" });
const villainSnapshot = fighter("VILLAIN", { name: "Magister Sorrel", playerName: "Player Two" });

const mockBattle: PublicBattleView = {
  battleId: "0000000000aa",
  combatStatus: "COMPLETED",
  rulesVersion: "battle-v1",
  winner: {
    characterId: "000000000001",
    side: "HERO",
    victoryReason: "KO",
  },
  roundCount: 2,
  eventCount: 4,
  narrationStatus: "PENDING",
  shareUrl: "/battles/0000000000aa",
  createdAt: "2026-10-20T12:00:00.000Z",
  participants: {
    hero: {
      characterId: "000000000001",
      side: "HERO",
      snapshot: heroSnapshot,
      startingHealth: 125,
      finalHealth: 125,
      isWinner: true,
    },
    villain: {
      characterId: "000000000002",
      side: "VILLAIN",
      snapshot: villainSnapshot,
      startingHealth: 125,
      finalHealth: 0,
      isWinner: false,
    },
  },
  events: [
    {
      sequence: 1,
      round: 1,
      type: "ROUND_STARTED",
      payload: { order: ["HERO", "VILLAIN"] },
    },
    {
      sequence: 2,
      round: 1,
      type: "ATTACK_RESOLVED",
      payload: {
        actorSide: "HERO",
        targetSide: "VILLAIN",
        action: "ATTACK",
        damage: 25,
        hpLost: 25,
        hpBefore: 125,
        hpAfter: 100,
        guardConsumed: false,
        targetLastAction: null,
      },
    },
    {
      sequence: 3,
      round: 1,
      type: "GUARD_APPLIED",
      payload: {
        actorSide: "VILLAIN",
        action: "GUARD",
        damage: 0,
        before: { hp: 100, guardActive: false, lastAction: null },
        after: { hp: 100, guardActive: true, lastAction: "GUARD" },
      },
    },
    {
      sequence: 4,
      round: 2,
      type: "BATTLE_ENDED",
      payload: {
        winnerSide: "HERO",
        victoryReason: "KO",
        finalStates: {
          hero: state("HERO", { hp: 125 }),
          villain: state("VILLAIN", { hp: 0 }),
        },
      },
    },
  ],
  narrative: null,
};

describe("BattleReplayView Component", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it("renders initial battle state at Step 0", () => {
    render(<BattleReplayView battle={mockBattle} />);

    expect(screen.getByRole("heading", { name: "Captain Ashveil" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Magister Sorrel" })).toBeInTheDocument();
    expect(screen.getByText("Step 0 / 4")).toBeInTheDocument();
    expect(screen.getByText("Round 1 / 20")).toBeInTheDocument();

    // Both start at 125 / 125 HP
    const hpElements = screen.getAllByText("125 / 125 HP");
    expect(hpElements).toHaveLength(2);

    // Outcome banner is hidden at step 0
    expect(screen.queryByText("Victorious Champion")).not.toBeInTheDocument();
  });

  it("advances step-by-step and updates HP and actions", () => {
    render(<BattleReplayView battle={mockBattle} />);

    const stepForwardBtn = screen.getByRole("button", { name: "Next event" });

    // Step 1: ROUND_STARTED
    fireEvent.click(stepForwardBtn);
    expect(screen.getByText("Step 1 / 4")).toBeInTheDocument();
    expect(screen.getByText("Round 1 Began")).toBeInTheDocument();

    // Step 2: ATTACK_RESOLVED
    fireEvent.click(stepForwardBtn);
    expect(screen.getByText("Step 2 / 4")).toBeInTheDocument();
    expect(screen.getByText("100 / 125 HP")).toBeInTheDocument();
    expect(screen.getByText("-25 HP")).toBeInTheDocument();

    // Step 3: GUARD_APPLIED
    fireEvent.click(stepForwardBtn);
    expect(screen.getByText("Step 3 / 4")).toBeInTheDocument();
    expect(screen.getByText("Guard")).toBeInTheDocument();

    // Step Back to Step 2 restores HP and clears Guard
    const stepBackBtn = screen.getByRole("button", { name: "Previous event" });
    fireEvent.click(stepBackBtn);
    expect(screen.getByText("Step 2 / 4")).toBeInTheDocument();
    expect(screen.queryByText("Guard")).not.toBeInTheDocument();
  });

  it("jumps to outcome and displays victor banner with share button", () => {
    render(<BattleReplayView battle={mockBattle} />);

    const jumpToEndBtn = screen.getByRole("button", { name: "Jump to outcome" });
    fireEvent.click(jumpToEndBtn);

    expect(screen.getByText("Step 4 / 4")).toBeInTheDocument();
    expect(screen.getByText("Victorious Champion")).toBeInTheDocument();
    expect(screen.getByText("Achieved through decisive knockout in the field of battle.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Share Replay/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /New Battle/i })).toHaveAttribute("href", "/arena");
  });

  it("copies share URL to clipboard when Share button is clicked", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    render(<BattleReplayView battle={mockBattle} />);
    fireEvent.click(screen.getByRole("button", { name: "Jump to outcome" }));

    const shareBtn = screen.getByRole("button", { name: /Share Replay/i });
    fireEvent.click(shareBtn);

    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining("/battles/0000000000aa"));
    expect(await screen.findByText(/Copied Link/i)).toBeInTheDocument();
  });

  it("handles auto-play timer advancing events", () => {
    vi.useFakeTimers();
    render(<BattleReplayView battle={mockBattle} />);

    const playBtn = screen.getByRole("button", { name: /Play replay/i });
    fireEvent.click(playBtn);

    // Advances step by step
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    expect(screen.getByText("Step 1 / 4")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1300);
    });
    expect(screen.getByText("Step 2 / 4")).toBeInTheDocument();
  });
});
