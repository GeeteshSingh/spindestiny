import { act, render } from "@testing-library/react";
import axe from "axe-core";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { ArenaStage } from "@/components/arena/arena-stage";
import { BattleReplayView } from "@/components/battle/battle-replay-view";
import { fighter, state } from "../../helpers/battle-fixtures";
import type { PublicCharacter } from "@/lib/characters/public-view";
import type { PublicBattleView } from "@/lib/battles/repository";
import { publicCharacter } from "../../helpers/public-fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

async function scan(element: ReactElement) {
  const { container } = render(<main>{element}</main>);
  await act(async () => {});
  const results = await axe.run(container, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    rules: { "color-contrast": { enabled: false } }, // color-contrast is evaluated in browser/Playwright
  });
  return results.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`
  );
}

const heroChar: PublicCharacter = {
  ...publicCharacter,
  id: "000000000001",
  name: "Captain Ashveil",
  alignment: "hero",
};

const villainChar: PublicCharacter = {
  ...publicCharacter,
  id: "000000000002",
  name: "Magister Sorrel",
  alignment: "villain",
};

const mockBattle: PublicBattleView = {
  battleId: "0000000000aa",
  combatStatus: "COMPLETED",
  rulesVersion: "battle-v1",
  winner: {
    characterId: "000000000001",
    side: "HERO",
    victoryReason: "KO",
  },
  roundCount: 1,
  eventCount: 2,
  narrationStatus: "PENDING",
  shareUrl: "/battles/0000000000aa",
  createdAt: "2026-10-20T12:00:00.000Z",
  participants: {
    hero: {
      characterId: "000000000001",
      side: "HERO",
      snapshot: fighter("HERO"),
      startingHealth: 125,
      finalHealth: 125,
      isWinner: true,
    },
    villain: {
      characterId: "000000000002",
      side: "VILLAIN",
      snapshot: fighter("VILLAIN"),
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

describe("Arena and Battle Replay Accessibility (WCAG 2.0–2.2 A/AA)", () => {
  it("ArenaStage (empty state) has zero accessibility violations", async () => {
    expect(await scan(<ArenaStage />)).toEqual([]);
  });

  it("ArenaStage (fighters selected) has zero accessibility violations", async () => {
    expect(await scan(<ArenaStage initialHero={heroChar} initialVillain={villainChar} />)).toEqual([]);
  });

  it("BattleReplayView has zero accessibility violations", async () => {
    expect(await scan(<BattleReplayView battle={mockBattle} />)).toEqual([]);
  });
});
