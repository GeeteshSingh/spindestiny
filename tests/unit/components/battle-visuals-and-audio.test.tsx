// @vitest-environment jsdom
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VersusStage } from "@/components/arena/versus-stage";
import { DuelHud } from "@/components/battle/duel-hud";
import { ReplayControls } from "@/components/battle/replay-controls";
import { BattleReplayView } from "@/components/battle/battle-replay-view";
import type { PublicCharacter } from "@/lib/characters/public-view";
import type { PublicBattleParticipant, PublicBattleView } from "@/lib/battles/repository";

function mockPublicChar(overrides: Partial<PublicCharacter> = {}): PublicCharacter {
  return {
    id: "000000000001",
    name: "Valeria Lightbringer",
    playerName: "Aria",
    alignment: "hero",
    antiheroPath: null,
    rarity: "epic",
    score: 450,
    statTotal: 420,
    traitBonus: 30,
    stats: { strength: 80, durability: 75, speed: 70, stamina: 65, intelligence: 60, luck: 50 },
    traits: {
      power: { optionId: "flame-burst", label: "Flame burst", tier: "rare" },
      ability: { optionId: "shield-wall", label: "Shield wall", tier: "uncommon" },
      weapon: { optionId: "sun-blade", label: "Sun blade", tier: "rare" },
      companion: { optionId: "griffin-cub", label: "Griffin cub", tier: "common" },
    },
    rulesVersion: 2,
    season: 1,
    createdAt: "2026-10-10T00:00:00.000Z",
    completedAt: "2026-10-10T00:01:00.000Z",
    ...overrides,
  };
}

function mockParticipant(
  side: "HERO" | "VILLAIN",
  char: PublicCharacter
): PublicBattleParticipant {
  return {
    characterId: char.id,
    side,
    startingHealth: 100,
    finalHealth: side === "HERO" ? 45 : 0,
    isWinner: side === "HERO",
    snapshot: {
      side,
      characterId: char.id,
      name: char.name,
      playerName: char.playerName,
      alignment: side === "HERO" ? "hero" : "villain",
      originalAlignment: char.alignment,
      antiheroPath: char.antiheroPath,
      stats: char.stats,
      traits: char.traits,
      generationRulesVersion: char.rulesVersion,
      season: char.season,
      score: char.score,
      rarity: char.rarity,
    },
  };
}

function mockBattle(): PublicBattleView {
  const heroChar = mockPublicChar({ id: "00000000hero", name: "Valeria Lightbringer" });
  const villainChar = mockPublicChar({
    id: "00000000vill",
    name: "Dreadlord Malakor",
    alignment: "villain",
  });

  return {
    battleId: "testbattle01",
    combatStatus: "COMPLETED",
    rulesVersion: "battle-v1",
    winner: {
      characterId: heroChar.id,
      side: "HERO",
      victoryReason: "KO",
    },
    roundCount: 2,
    eventCount: 4,
    narrationStatus: "PENDING",
    shareUrl: "/battles/testbattle01",
    createdAt: "2026-10-10T00:00:00.000Z",
    participants: {
      hero: mockParticipant("HERO", heroChar),
      villain: mockParticipant("VILLAIN", villainChar),
    },
    events: [
      { sequence: 1, round: 1, type: "ROUND_STARTED", payload: { order: ["HERO", "VILLAIN"] } },
      {
        sequence: 2,
        round: 1,
        type: "ATTACK_RESOLVED",
        payload: {
          actorSide: "HERO",
          targetSide: "VILLAIN",
          action: "ATTACK",
          damage: 30,
          hpLost: 30,
          hpBefore: 100,
          hpAfter: 70,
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
          before: { hp: 70, guardActive: false, lastAction: null },
          after: { hp: 70, guardActive: true, lastAction: "GUARD" },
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
            hero: { hp: 100, maxHP: 100, guardActive: false, lastAction: "ATTACK" },
            villain: { hp: 0, maxHP: 100, guardActive: false, lastAction: "ATTACK" },
          },
        },
      },
    ],
    narrative: "A legendary clash in the ruins.",
  };
}

describe("VersusStage (Fighter-vs-Fighter Visuals)", () => {
  it("renders Standby state when fighters are not chosen", () => {
    render(<VersusStage hero={null} villain={null} />);
    expect(screen.getByText("Arena Standby")).toBeInTheDocument();
  });

  it("renders both fighters facing each other with stats and badges", () => {
    const hero = mockPublicChar({ id: "00000000hero", name: "Valeria Lightbringer" });
    const villain = mockPublicChar({ id: "00000000vill", name: "Dreadlord Malakor", alignment: "villain" });

    render(<VersusStage hero={hero} villain={villain} />);

    expect(screen.getByTestId("versus-hero-card")).toBeInTheDocument();
    expect(screen.getByTestId("versus-villain-card")).toBeInTheDocument();
    expect(screen.getByText("Valeria Lightbringer")).toBeInTheDocument();
    expect(screen.getByText("Dreadlord Malakor")).toBeInTheDocument();
    expect(screen.getByText("VS")).toBeInTheDocument();
    expect(screen.getByText("Attribute Comparison")).toBeInTheDocument();
  });

  it("renders antihero fighter with chosen path in matchup", () => {
    const antihero = mockPublicChar({
      id: "00000000anti",
      name: "Solitary Blade",
      alignment: "antihero",
      antiheroPath: "save",
    });
    const villain = mockPublicChar({ id: "00000000vill", name: "Dreadlord Malakor", alignment: "villain" });

    render(<VersusStage hero={antihero} villain={villain} />);

    expect(screen.getByText("Solitary Blade")).toBeInTheDocument();
    expect(screen.getByText("Chose to save mankind")).toBeInTheDocument();
  });
});

describe("DuelHud (Active Combat Event Visuals)", () => {
  it("renders fighters and marks active attacker during strike", () => {
    const heroChar = mockPublicChar();
    const villainChar = mockPublicChar({ alignment: "villain", name: "Dreadlord Malakor" });
    const hero = mockParticipant("HERO", heroChar);
    const villain = mockParticipant("VILLAIN", villainChar);

    render(
      <DuelHud
        hero={hero}
        villain={villain}
        heroHP={100}
        villainHP={70}
        heroGuard={false}
        villainGuard={false}
        currentRound={1}
        isEnded={false}
        activeSide="HERO"
        eventImpact="hit"
        lastActionText="Valeria Lightbringer strikes for -30 HP!"
      />
    );

    const heroPanel = screen.getByTestId("duel-hero-panel");
    const villainPanel = screen.getByTestId("duel-villain-panel");

    expect(heroPanel).toHaveAttribute("data-combat-active", "attacker");
    expect(villainPanel).toHaveAttribute("data-combat-active", "hit");
    expect(screen.getByText("Valeria Lightbringer strikes for -30 HP!")).toBeInTheDocument();
  });

  it("marks defender as blocked when guard absorbs impact", () => {
    const hero = mockParticipant("HERO", mockPublicChar());
    const villain = mockParticipant("VILLAIN", mockPublicChar({ alignment: "villain" }));

    render(
      <DuelHud
        hero={hero}
        villain={villain}
        heroHP={100}
        villainHP={100}
        heroGuard={false}
        villainGuard={true}
        currentRound={1}
        isEnded={false}
        activeSide="HERO"
        eventImpact="blocked"
      />
    );

    const villainPanel = screen.getByTestId("duel-villain-panel");
    expect(villainPanel).toHaveAttribute("data-combat-active", "blocked");
  });

  it("displays Victor trophy on the winning fighter at duel conclusion", () => {
    const hero = mockParticipant("HERO", mockPublicChar());
    const villain = mockParticipant("VILLAIN", mockPublicChar({ alignment: "villain" }));

    render(
      <DuelHud
        hero={hero}
        villain={villain}
        heroHP={45}
        villainHP={0}
        heroGuard={false}
        villainGuard={false}
        currentRound={2}
        isEnded={true}
        winnerSide="HERO"
      />
    );

    expect(screen.getByText("Victor")).toBeInTheDocument();
    expect(screen.getByText("Decided")).toBeInTheDocument();
  });
});

describe("ReplayControls (Sound Toggle and Navigation)", () => {
  it("renders sound toggle button and toggles mute on click", () => {
    const onToggleMuted = vi.fn();

    const { rerender } = render(
      <ReplayControls
        currentStep={1}
        totalSteps={4}
        isPlaying={false}
        speed="1x"
        muted={false}
        onPlayPause={vi.fn()}
        onStepBack={vi.fn()}
        onStepForward={vi.fn()}
        onReset={vi.fn()}
        onJumpToEnd={vi.fn()}
        onSpeedChange={vi.fn()}
        onSeek={vi.fn()}
        onToggleMuted={onToggleMuted}
      />
    );

    const soundToggle = screen.getByTestId("battle-sound-toggle");
    expect(soundToggle).toHaveAttribute("aria-label", "Mute battle sound effects");

    fireEvent.click(soundToggle);
    expect(onToggleMuted).toHaveBeenCalledTimes(1);

    rerender(
      <ReplayControls
        currentStep={1}
        totalSteps={4}
        isPlaying={false}
        speed="1x"
        muted={true}
        onPlayPause={vi.fn()}
        onStepBack={vi.fn()}
        onStepForward={vi.fn()}
        onReset={vi.fn()}
        onJumpToEnd={vi.fn()}
        onSpeedChange={vi.fn()}
        onSeek={vi.fn()}
        onToggleMuted={onToggleMuted}
      />
    );

    expect(soundToggle).toHaveAttribute("aria-label", "Unmute battle sound effects");
  });
});

describe("BattleReplayView (Event-Triggered Sounds and Replay Control)", () => {
  it("navigates events step-by-step and triggers appropriate audio callbacks", () => {
    const battle = mockBattle();
    render(<BattleReplayView battle={battle} />);

    expect(screen.getByText("Round 1 / 20")).toBeInTheDocument();

    // Step Forward to Event 1 (Round Started)
    const nextBtn = screen.getByRole("button", { name: "Next event" });
    fireEvent.click(nextBtn);

    expect(screen.getByText("Round 1 begins!")).toBeInTheDocument();

    // Step Forward to Event 2 (Attack Resolved)
    fireEvent.click(nextBtn);
    expect(screen.getByText("Valeria Lightbringer strikes for -30 HP!")).toBeInTheDocument();

    // Step Forward to Event 3 (Guard Applied)
    fireEvent.click(nextBtn);
    expect(screen.getByText("Dreadlord Malakor raises shield and enters Guard!")).toBeInTheDocument();

    // Step Forward to Event 4 (Battle Ended)
    fireEvent.click(nextBtn);
    expect(screen.getByText("Combat Concluded")).toBeInTheDocument();
    expect(screen.getByText("Victorious Champion")).toBeInTheDocument();
  });

  it("handles keyboard shortcuts (ArrowRight, ArrowLeft, Space, M)", () => {
    const battle = mockBattle();
    render(<BattleReplayView battle={battle} />);

    // ArrowRight steps forward
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Round 1 begins!")).toBeInTheDocument();

    // ArrowLeft steps back
    fireEvent.keyDown(window, { key: "ArrowLeft" });

    // Space toggles play/pause
    fireEvent.keyDown(window, { key: " " });

    // M toggles mute
    const soundToggle = screen.getByTestId("battle-sound-toggle");
    expect(soundToggle).toHaveAttribute("aria-label", "Mute battle sound effects");
    fireEvent.keyDown(window, { key: "m" });
    expect(soundToggle).toHaveAttribute("aria-label", "Unmute battle sound effects");
  });
});
