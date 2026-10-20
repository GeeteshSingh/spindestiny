// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { PublicCharacter } from "@/lib/characters/public-view";
import {
  buildFighterPair,
  characterToFighterSnapshot,
  FighterEligibilityError,
} from "@/lib/battles/snapshot";

function mockCharacter(overrides: Partial<PublicCharacter> = {}): PublicCharacter {
  return {
    id: "000000000001",
    name: "Captain Ashveil",
    playerName: "PlayerOne",
    alignment: "hero",
    antiheroPath: null,
    rarity: "common",
    score: 300,
    statTotal: 300,
    traitBonus: 0,
    stats: { strength: 50, speed: 50, intelligence: 50, durability: 50, stamina: 50, luck: 50 },
    traits: {
      power: { optionId: "ember-touch", label: "Ember touch", tier: "common" },
      ability: { optionId: "night-sight", label: "Night sight", tier: "common" },
      weapon: { optionId: "rusty-dagger", label: "Rusty dagger", tier: "common" },
      companion: { optionId: "grumpy-cat", label: "Grumpy cat", tier: "common" },
    },
    rulesVersion: 1,
    season: 1,
    createdAt: "2026-10-10T00:00:00.000Z",
    completedAt: "2026-10-10T00:01:00.000Z",
    ...overrides,
  };
}

describe("characterToFighterSnapshot", () => {
  it("maps a valid public character to a FighterSnapshot", () => {
    const char = mockCharacter();
    const snapshot = characterToFighterSnapshot(char, "HERO");

    expect(snapshot).toEqual({
      side: "HERO",
      characterId: "000000000001",
      name: "Captain Ashveil",
      playerName: "PlayerOne",
      alignment: "hero",
      originalAlignment: "hero",
      antiheroPath: null,
      stats: { strength: 50, speed: 50, intelligence: 50, durability: 50, stamina: 50, luck: 50 },
      traits: {
        power: { optionId: "ember-touch", label: "Ember touch", tier: "common" },
        ability: { optionId: "night-sight", label: "Night sight", tier: "common" },
        weapon: { optionId: "rusty-dagger", label: "Rusty dagger", tier: "common" },
        companion: { optionId: "grumpy-cat", label: "Grumpy cat", tier: "common" },
      },
      generationRulesVersion: 1,
      season: 1,
      score: 300,
      rarity: "common",
    });
  });

  it("throws FighterEligibilityError when character is not completed", () => {
    const char = mockCharacter({ completedAt: "" });
    expect(() => characterToFighterSnapshot(char, "HERO")).toThrow(FighterEligibilityError);
  });

  it("throws FighterEligibilityError when hero has villain alignment", () => {
    const char = mockCharacter({ alignment: "villain" });
    expect(() => characterToFighterSnapshot(char, "HERO")).toThrow(FighterEligibilityError);
  });

  it("throws FighterEligibilityError when villain has hero alignment", () => {
    const char = mockCharacter({ alignment: "hero" });
    expect(() => characterToFighterSnapshot(char, "VILLAIN")).toThrow(FighterEligibilityError);
  });

  it("maps an Antihero with path save fighting on HERO side while preserving antihero identity", () => {
    const char = mockCharacter({
      id: "00000000anti",
      name: "The Grey Wanderer",
      alignment: "antihero",
      antiheroPath: "save",
    });
    const snapshot = characterToFighterSnapshot(char, "HERO");

    expect(snapshot.side).toBe("HERO");
    expect(snapshot.alignment).toBe("hero"); // Combat-side alignment
    expect(snapshot.originalAlignment).toBe("antihero"); // Preserved identity
    expect(snapshot.antiheroPath).toBe("save");
  });

  it("maps an Antihero with path destroy fighting on VILLAIN side while preserving antihero identity", () => {
    const char = mockCharacter({
      id: "00000000anti",
      name: "The Grey Wanderer",
      alignment: "antihero",
      antiheroPath: "destroy",
    });
    const snapshot = characterToFighterSnapshot(char, "VILLAIN");

    expect(snapshot.side).toBe("VILLAIN");
    expect(snapshot.alignment).toBe("villain"); // Combat-side alignment
    expect(snapshot.originalAlignment).toBe("antihero"); // Preserved identity
    expect(snapshot.antiheroPath).toBe("destroy");
  });

});

describe("buildFighterPair", () => {
  it("creates a normalized fighter pair from valid Hero and Villain characters", () => {
    const hero = mockCharacter({ id: "000000000001", alignment: "hero", name: "Hero One" });
    const villain = mockCharacter({
      id: "000000000002",
      alignment: "villain",
      name: "Villain Two",
    });

    const pair = buildFighterPair(hero, villain);
    expect(pair.hero.side).toBe("HERO");
    expect(pair.hero.characterId).toBe("000000000001");
    expect(pair.villain.side).toBe("VILLAIN");
    expect(pair.villain.characterId).toBe("000000000002");
  });

  it("rejects when Hero is null or missing", () => {
    const villain = mockCharacter({ id: "000000000002", alignment: "villain" });
    expect(() => buildFighterPair(null, villain)).toThrowError("Hero fighter not found");
  });

  it("rejects when Villain is null or missing", () => {
    const hero = mockCharacter({ id: "000000000001", alignment: "hero" });
    expect(() => buildFighterPair(hero, null)).toThrowError("Villain fighter not found");
  });

  it("rejects self-battle when Hero and Villain share the same characterId", () => {
    const hero = mockCharacter({ id: "000000000001", alignment: "hero" });
    const villain = mockCharacter({ id: "000000000001", alignment: "villain" });
    expect(() => buildFighterPair(hero, villain)).toThrowError("A character cannot battle itself");
  });
});
