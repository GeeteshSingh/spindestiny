import { Prisma, type PrismaClient } from "@prisma/client";
import { generatePublicId, PUBLIC_ID_PATTERN } from "@/lib/sessions/crypto";
import type { BattleResult, FighterSnapshot, Side, VictoryReason } from "./domain";

export class IdempotencyConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IdempotencyConflictError";
  }
}

export type PersistedBattleSummary = {
  battleId: string;
  combatStatus: "COMPLETED";
  rulesVersion: string;
  winner: {
    characterId: string;
    side: Side;
    victoryReason: VictoryReason;
  };
  roundCount: number;
  eventCount: number;
  narrationStatus: "PENDING" | "COMPLETED" | "FAILED";
  shareUrl: string;
  createdAt: string;
  isReplay?: boolean;
};

export type PublicBattleParticipant = {
  characterId: string;
  side: Side;
  snapshot: FighterSnapshot;
  startingHealth: number;
  finalHealth: number;
  isWinner: boolean;
};

export type PublicBattleView = PersistedBattleSummary & {
  participants: {
    hero: PublicBattleParticipant;
    villain: PublicBattleParticipant;
  };
  events: Array<{
    sequence: number;
    round: number;
    type: string;
    payload: unknown;
  }>;
  narrative: string | null;
};

function isIdempotencyKeyConflict(error: Prisma.PrismaClientKnownRequestError): boolean {
  if (error.code !== "P2002") return false;
  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.some((t) => typeof t === "string" && t.toLowerCase().includes("idempotencykey"));
  }
  if (typeof target === "string") {
    return target.toLowerCase().includes("idempotencykey");
  }
  // Target metadata omitted or non-standard by database driver
  return true;
}

export async function saveBattle(
  db: PrismaClient | Prisma.TransactionClient,
  result: BattleResult,
  idempotencyKey?: string | null
): Promise<PersistedBattleSummary> {
  const winnerCharId =
    result.winnerSide === "HERO"
      ? result.snapshots.hero.characterId
      : result.snapshots.villain.characterId;

  const replay = async (key: string): Promise<PersistedBattleSummary | null> => {
    const existing = await db.battle.findUnique({
      where: { idempotencyKey: key },
      include: { participants: true },
    });

    if (!existing) return null;

    const heroParticipant = existing.participants.find((p) => p.side === "HERO");
    const villainParticipant = existing.participants.find((p) => p.side === "VILLAIN");

    // Verify that the requested fighters match the stored idempotency record
    if (
      heroParticipant?.characterId !== result.snapshots.hero.characterId ||
      villainParticipant?.characterId !== result.snapshots.villain.characterId
    ) {
      throw new IdempotencyConflictError(
        `Idempotency key "${key}" already used for a different fighter pairing.`
      );
    }

    return {
      battleId: existing.publicId,
      combatStatus: "COMPLETED",
      rulesVersion: existing.rulesVersion,
      winner: {
        characterId: existing.winnerCharId,
        side: existing.winnerSide as Side,
        victoryReason: existing.victoryReason as VictoryReason,
      },
      roundCount: existing.roundCount,
      eventCount: existing.eventCount,
      narrationStatus: existing.narrationStatus,
      shareUrl: `/battles/${existing.publicId}`,
      createdAt: existing.createdAt.toISOString(),
      isReplay: true,
    };
  };

  // If idempotency key provided, check fast path if already recorded
  if (idempotencyKey) {
    const existing = await replay(idempotencyKey);
    if (existing) {
      return existing;
    }
  }

  // Attempt creation with retry on rare publicId collisions (~1 in 2^62)
  for (let attempt = 0; attempt < 3; attempt++) {
    const publicId = generatePublicId();

    try {
      const battle = await db.battle.create({
        data: {
          publicId,
          idempotencyKey: idempotencyKey ?? null,
          combatStatus: "COMPLETED",
          narrationStatus: "PENDING",
          rulesVersion: result.rulesVersion,
          winnerSide: result.winnerSide,
          winnerCharId,
          victoryReason: result.victoryReason,
          roundCount: result.rounds,
          eventCount: result.events.length,
          participants: {
            create: [
              {
                characterId: result.snapshots.hero.characterId,
                side: "HERO",
                characterSnapshot: result.snapshots.hero as unknown as Prisma.InputJsonValue,
                startingHealth: result.finalStates.hero.maxHP,
                finalHealth: result.finalStates.hero.hp,
                isWinner: result.winnerSide === "HERO",
              },
              {
                characterId: result.snapshots.villain.characterId,
                side: "VILLAIN",
                characterSnapshot: result.snapshots.villain as unknown as Prisma.InputJsonValue,
                startingHealth: result.finalStates.villain.maxHP,
                finalHealth: result.finalStates.villain.hp,
                isWinner: result.winnerSide === "VILLAIN",
              },
            ],
          },
          events: {
            createMany: {
              data: result.events.map((e) => ({
                sequence: e.sequence,
                round: e.round,
                eventType: e.type,
                payload: (e as { payload: unknown }).payload as unknown as Prisma.InputJsonValue,
              })),
            },
          },
        },
      });

      return {
        battleId: battle.publicId,
        combatStatus: "COMPLETED",
        rulesVersion: battle.rulesVersion,
        winner: {
          characterId: battle.winnerCharId,
          side: battle.winnerSide as Side,
          victoryReason: battle.victoryReason as VictoryReason,
        },
        roundCount: battle.roundCount,
        eventCount: battle.eventCount,
        narrationStatus: battle.narrationStatus,
        shareUrl: `/battles/${battle.publicId}`,
        createdAt: battle.createdAt.toISOString(),
        isReplay: false,
      };
    } catch (error) {
      // Handle unique constraint conflict (P2002)
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        if (idempotencyKey && isIdempotencyKeyConflict(error)) {
          // Lost a concurrent race on the idempotency key: retrieve the winner's battle
          const winner = await replay(idempotencyKey);
          if (winner) {
            return winner;
          }
        }
        // If not an idempotency key conflict (or key not found in replay), assume publicId collision and retry
        continue;
      }
      // Re-throw ordinary database errors without swallowing or converting them to success
      throw error;
    }
  }

  throw new Error("Could not allocate a unique battle public id after maximum attempts.");
}

export async function findBattleByPublicId(
  db: PrismaClient,
  publicId: string
): Promise<PublicBattleView | null> {
  if (!PUBLIC_ID_PATTERN.test(publicId)) return null;

  const battle = await db.battle.findUnique({
    where: { publicId },
    include: {
      participants: true,
      events: {
        orderBy: { sequence: "asc" },
      },
      narratives: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!battle) return null;

  const heroParticipant = battle.participants.find((p) => p.side === "HERO");
  const villainParticipant = battle.participants.find((p) => p.side === "VILLAIN");

  if (!heroParticipant || !villainParticipant) {
    return null;
  }

  return {
    battleId: battle.publicId,
    combatStatus: "COMPLETED",
    rulesVersion: battle.rulesVersion,
    winner: {
      characterId: battle.winnerCharId,
      side: battle.winnerSide as Side,
      victoryReason: battle.victoryReason as VictoryReason,
    },
    roundCount: battle.roundCount,
    eventCount: battle.eventCount,
    narrationStatus: battle.narrationStatus,
    shareUrl: `/battles/${battle.publicId}`,
    createdAt: battle.createdAt.toISOString(),
    participants: {
      hero: {
        characterId: heroParticipant.characterId,
        side: "HERO",
        snapshot: heroParticipant.characterSnapshot as unknown as FighterSnapshot,
        startingHealth: heroParticipant.startingHealth,
        finalHealth: heroParticipant.finalHealth,
        isWinner: heroParticipant.isWinner,
      },
      villain: {
        characterId: villainParticipant.characterId,
        side: "VILLAIN",
        snapshot: villainParticipant.characterSnapshot as unknown as FighterSnapshot,
        startingHealth: villainParticipant.startingHealth,
        finalHealth: villainParticipant.finalHealth,
        isWinner: villainParticipant.isWinner,
      },
    },
    events: battle.events.map((e) => ({
      sequence: e.sequence,
      round: e.round,
      type: e.eventType,
      payload: e.payload,
    })),
    narrative: battle.narratives[0]?.narration ?? null,
  };
}
