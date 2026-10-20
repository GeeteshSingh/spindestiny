// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { Prisma, type PrismaClient } from "@prisma/client";
import { CURRENT_RULES } from "@/lib/generation/rules";
import { initiateBattle, getBattle, listEligibleFighters } from "@/lib/battles/service";
import { IdempotencyConflictError } from "@/lib/battles/repository";

const mockHeroDbRow = {
  id: "000000000001",
  sessionId: "11111111-1111-1111-1111-111111111111",
  name: "Captain Ashveil",
  playerName: "PlayerHero",
  alignment: "HERO",
  strength: 70,
  speed: 80,
  intelligence: 50,
  durability: 60,
  stamina: 50,
  luck: 50,
  powerId: "ember-touch",
  abilityId: "night-sight",
  weaponId: "rusty-dagger",
  companionId: "grumpy-cat",
  statTotal: 360,
  traitBonus: 0,
  score: 360,
  rarity: "RARE",
  rulesVersion: 1,
  rulesHash: "abc",
  season: 1,
  createdAt: new Date("2026-10-10T00:00:00Z"),
  completedAt: new Date("2026-10-10T00:01:00Z"),
  hiddenAt: null,
  antiheroPath: null,
};

const mockVillainDbRow = {
  id: "000000000002",
  sessionId: "22222222-2222-2222-2222-222222222222",
  name: "Magister Sorrel",
  playerName: "PlayerVillain",
  alignment: "VILLAIN",
  strength: 65,
  speed: 55,
  intelligence: 60,
  durability: 70,
  stamina: 50,
  luck: 50,
  powerId: "ember-touch",
  abilityId: "night-sight",
  weaponId: "rusty-dagger",
  companionId: "grumpy-cat",
  statTotal: 350,
  traitBonus: 0,
  score: 350,
  rarity: "UNCOMMON",
  rulesVersion: 1,
  rulesHash: "abc",
  season: 1,
  createdAt: new Date("2026-10-10T00:00:00Z"),
  completedAt: new Date("2026-10-10T00:01:00Z"),
  hiddenAt: null,
  antiheroPath: null,
};

function createMockDb(overrides: Record<string, unknown> = {}) {
  const characters = new Map<string, typeof mockHeroDbRow>([
    [mockHeroDbRow.id, { ...mockHeroDbRow }],
    [mockVillainDbRow.id, { ...mockVillainDbRow }],
  ]);

  return {
    character: {
      findFirst: vi.fn(async ({ where }: { where: { id: string } }) => {
        const char = characters.get(where.id);
        if (!char) return null;
        if (where && "completedAt" in where && !char.completedAt) return null;
        if (where && "hiddenAt" in where && char.hiddenAt !== null) return null;
        return char;
      }),
      findMany: vi.fn(async ({ where, take }: { where: { OR?: Array<{ alignment?: string }>; alignment?: string }; take: number }) => {
        const matches = Array.from(characters.values()).filter((c) => {
          if (!c.completedAt || c.hiddenAt) return false;
          if (where.OR) {
            return where.OR.some((clause: { alignment?: string }) => clause.alignment === c.alignment);
          }
          if (where.alignment) {
            return c.alignment === where.alignment;
          }
          return true;
        });
        return matches.slice(0, take);
      }),
    },
    battle: {
      findUnique: vi.fn(
        async ({ where }: { where: { idempotencyKey?: string; publicId?: string } }) => {
          if (where.idempotencyKey === "existing-key") {
            return {
              id: "battle-uuid",
              publicId: "existing0001",
              idempotencyKey: "existing-key",
              combatStatus: "COMPLETED",
              narrationStatus: "PENDING",
              rulesVersion: "battle-v1",
              winnerSide: "HERO",
              winnerCharId: mockHeroDbRow.id,
              victoryReason: "KO",
              roundCount: 8,
              eventCount: 17,
              createdAt: new Date("2026-10-10T00:00:00Z"),
              participants: [
                { side: "HERO", characterId: mockHeroDbRow.id },
                { side: "VILLAIN", characterId: mockVillainDbRow.id },
              ],
            };
          }
          if (where.idempotencyKey === "conflict-key") {
            return {
              id: "conflict-uuid",
              publicId: "conflict0001",
              idempotencyKey: "conflict-key",
              participants: [
                { side: "HERO", characterId: "differenthero" },
                { side: "VILLAIN", characterId: mockVillainDbRow.id },
              ],
            };
          }
          if (where.publicId === "foundbattle1") {
            return {
              publicId: "foundbattle1",
              rulesVersion: "battle-v1",
              winnerSide: "HERO",
              winnerCharId: mockHeroDbRow.id,
              victoryReason: "KO",
              roundCount: 5,
              eventCount: 11,
              narrationStatus: "COMPLETED",
              createdAt: new Date("2026-10-10T00:00:00Z"),
              participants: [
                {
                  side: "HERO",
                  characterId: mockHeroDbRow.id,
                  characterSnapshot: { side: "HERO", characterId: mockHeroDbRow.id },
                  startingHealth: 130,
                  finalHealth: 45,
                  isWinner: true,
                },
                {
                  side: "VILLAIN",
                  characterId: mockVillainDbRow.id,
                  characterSnapshot: { side: "VILLAIN", characterId: mockVillainDbRow.id },
                  startingHealth: 135,
                  finalHealth: 0,
                  isWinner: false,
                },
              ],
              events: [
                {
                  sequence: 1,
                  round: 1,
                  eventType: "ROUND_STARTED",
                  payload: { order: ["HERO", "VILLAIN"] },
                },
              ],
              narratives: [{ narration: "The hero stood tall amidst the ashes." }],
            };
          }
          return null;
        }
      ),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        return {
          publicId: data.publicId,
          rulesVersion: data.rulesVersion,
          winnerSide: data.winnerSide,
          winnerCharId: data.winnerCharId,
          victoryReason: data.victoryReason,
          roundCount: data.roundCount,
          eventCount: data.eventCount,
          narrationStatus: data.narrationStatus,
          createdAt: new Date(),
        };
      }),
    },
    ...overrides,
  } as unknown as PrismaClient;
}

describe("initiateBattle", () => {
  it("successfully simulates and saves a battle between eligible fighters", async () => {
    const db = createMockDb();
    const result = await initiateBattle(
      { db, rules: CURRENT_RULES },
      {
        heroCharacterId: mockHeroDbRow.id,
        villainCharacterId: mockVillainDbRow.id,
      }
    );

    expect(result.combatStatus).toBe("COMPLETED");
    expect(result.rulesVersion).toBe("battle-v1");
    expect(result.winner).toBeDefined();
    expect(["HERO", "VILLAIN"]).toContain(result.winner.side);
    expect(result.battleId).toHaveLength(12);
    expect(result.shareUrl).toBe(`/battles/${result.battleId}`);
    expect(db.battle.create).toHaveBeenCalledOnce();
  });

  it("returns existing battle when idempotency key matches the same fighters", async () => {
    const db = createMockDb();
    const result = await initiateBattle(
      { db, rules: CURRENT_RULES },
      {
        heroCharacterId: mockHeroDbRow.id,
        villainCharacterId: mockVillainDbRow.id,
        idempotencyKey: "existing-key",
      }
    );

    expect(result.battleId).toBe("existing0001");
    expect(result.winner.side).toBe("HERO");
    expect(db.battle.create).not.toHaveBeenCalled();
  });

  it("throws IdempotencyConflictError when idempotency key is reused for different fighters", async () => {
    const db = createMockDb();
    await expect(
      initiateBattle(
        { db, rules: CURRENT_RULES },
        {
          heroCharacterId: mockHeroDbRow.id,
          villainCharacterId: mockVillainDbRow.id,
          idempotencyKey: "conflict-key",
        }
      )
    ).rejects.toThrow(IdempotencyConflictError);
  });

  it("resolves concurrent duplicate request race on P2002 by replaying winner's battle", async () => {
    const db = createMockDb();
    const battleMock = db.battle as unknown as { findUnique: unknown; create: unknown };
    let findUniqueCallCount = 0;

    // Simulate concurrent race: initial check sees nothing, create hits P2002, second findUnique gets winner
    battleMock.findUnique = vi.fn(async ({ where }: { where: { idempotencyKey?: string } }) => {
      findUniqueCallCount++;
      if (where.idempotencyKey === "race-key" && findUniqueCallCount > 1) {
        return {
          id: "winner-uuid",
          publicId: "winner000001",
          idempotencyKey: "race-key",
          combatStatus: "COMPLETED",
          narrationStatus: "PENDING",
          rulesVersion: "battle-v1",
          winnerSide: "HERO",
          winnerCharId: mockHeroDbRow.id,
          victoryReason: "KO",
          roundCount: 6,
          eventCount: 13,
          createdAt: new Date("2026-10-10T00:00:00Z"),
          participants: [
            { side: "HERO", characterId: mockHeroDbRow.id },
            { side: "VILLAIN", characterId: mockVillainDbRow.id },
          ],
        };
      }
      return null;
    });

    battleMock.create = vi.fn(async () => {
      throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.0.0",
        meta: { target: ["idempotencyKey"] },
      });
    });

    const result = await initiateBattle(
      { db, rules: CURRENT_RULES },
      {
        heroCharacterId: mockHeroDbRow.id,
        villainCharacterId: mockVillainDbRow.id,
        idempotencyKey: "race-key",
      }
    );

    expect(result.battleId).toBe("winner000001");
    expect(result.isReplay).toBe(true);
    expect(findUniqueCallCount).toBe(2);
  });

  it("throws IdempotencyConflictError on P2002 race if winner battle had different fighters", async () => {
    const db = createMockDb();
    const battleMock = db.battle as unknown as { findUnique: unknown; create: unknown };
    let findUniqueCallCount = 0;

    battleMock.findUnique = vi.fn(async ({ where }: { where: { idempotencyKey?: string } }) => {
      findUniqueCallCount++;
      if (where.idempotencyKey === "race-conflict" && findUniqueCallCount > 1) {
        return {
          id: "winner-uuid",
          publicId: "winner000002",
          idempotencyKey: "race-conflict",
          participants: [
            { side: "HERO", characterId: "different-hero-id" },
            { side: "VILLAIN", characterId: mockVillainDbRow.id },
          ],
        };
      }
      return null;
    });

    battleMock.create = vi.fn(async () => {
      throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.0.0",
        meta: { target: ["idempotencyKey"] },
      });
    });

    await expect(
      initiateBattle(
        { db, rules: CURRENT_RULES },
        {
          heroCharacterId: mockHeroDbRow.id,
          villainCharacterId: mockVillainDbRow.id,
          idempotencyKey: "race-conflict",
        }
      )
    ).rejects.toThrow(IdempotencyConflictError);
  });

  it("re-throws ordinary database errors and does not convert them to success", async () => {
    const db = createMockDb();
    const battleMock = db.battle as unknown as { create: unknown };

    battleMock.create = vi.fn(async () => {
      throw new Error("Database connection lost");
    });

    await expect(
      initiateBattle(
        { db, rules: CURRENT_RULES },
        {
          heroCharacterId: mockHeroDbRow.id,
          villainCharacterId: mockVillainDbRow.id,
          idempotencyKey: "normal-key",
        }
      )
    ).rejects.toThrow("Database connection lost");

    // Also verify non-P2002 Prisma error (e.g. P2003 FK constraint) is re-thrown
    battleMock.create = vi.fn(async () => {
      throw new Prisma.PrismaClientKnownRequestError("Foreign key constraint failed", {
        code: "P2003",
        clientVersion: "7.0.0",
      });
    });

    await expect(
      initiateBattle(
        { db, rules: CURRENT_RULES },
        {
          heroCharacterId: mockHeroDbRow.id,
          villainCharacterId: mockVillainDbRow.id,
        }
      )
    ).rejects.toThrow("Foreign key constraint failed");
  });

  it("retries on publicId collision and succeeds on subsequent attempt", async () => {
    const db = createMockDb();
    const battleMock = db.battle as unknown as { create: unknown };
    let createAttempts = 0;

    battleMock.create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      createAttempts++;
      if (createAttempts === 1) {
        throw new Prisma.PrismaClientKnownRequestError("Unique constraint on publicId", {
          code: "P2002",
          clientVersion: "7.0.0",
          meta: { target: ["publicId"] },
        });
      }
      return {
        publicId: data.publicId,
        rulesVersion: data.rulesVersion,
        winnerSide: data.winnerSide,
        winnerCharId: data.winnerCharId,
        victoryReason: data.victoryReason,
        roundCount: data.roundCount,
        eventCount: data.eventCount,
        narrationStatus: data.narrationStatus,
        createdAt: new Date(),
      };
    });

    const result = await initiateBattle(
      { db, rules: CURRENT_RULES },
      {
        heroCharacterId: mockHeroDbRow.id,
        villainCharacterId: mockVillainDbRow.id,
      }
    );

    expect(createAttempts).toBe(2);
    expect(result.battleId).toBeDefined();
    expect(result.isReplay).toBe(false);
  });
});

describe("getBattle", () => {
  it("returns full public view for an existing battle", async () => {
    const db = createMockDb();
    const battle = await getBattle({ db }, "foundbattle1");

    expect(battle).not.toBeNull();
    expect(battle?.battleId).toBe("foundbattle1");
    expect(battle?.winner.side).toBe("HERO");
    expect(battle?.participants.hero.characterId).toBe(mockHeroDbRow.id);
    expect(battle?.participants.villain.characterId).toBe(mockVillainDbRow.id);
    expect(battle?.narrative).toBe("The hero stood tall amidst the ashes.");
  });

  it("returns null when battle does not exist", async () => {
    const db = createMockDb();
    const battle = await getBattle({ db }, "unknown00000");
    expect(battle).toBeNull();
  });
});

describe("listEligibleFighters", () => {
  it("returns paginated public characters of the requested alignment", async () => {
    const db = createMockDb();
    const result = await listEligibleFighters({ db, rules: CURRENT_RULES }, { alignment: "HERO" });

    expect(result.characters).toHaveLength(1);
    expect(result.characters[0].alignment).toBe("hero");
    expect(result.characters[0].name).toBe("Captain Ashveil");
  });
});
