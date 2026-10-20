import { z } from "zod";
import type { PublicTrait } from "@/lib/characters/public-view";
import type { RarityId, StatId, TraitWheelId } from "@/lib/generation/rules-schema";

export type Side = "HERO" | "VILLAIN";
export type Action = "ATTACK" | "GUARD";
export type VictoryReason =
  "KO" | "HP_RATIO" | "DURABILITY_TIE" | "STRENGTH_TIE" | "SPEED_TIE" | "SIDE_TIE";
export type Stats = Readonly<Record<StatId, number>>;
export type FighterSnapshot = Readonly<{
  side: Side;
  characterId: string;
  name: string;
  playerName: string | null;
  alignment: "hero" | "villain";
  originalAlignment?: "hero" | "villain" | "antihero";
  antiheroPath?: "save" | "destroy" | null;
  portraitUrl?: string | null;
  stats: Stats;
  traits: Readonly<Record<TraitWheelId, Readonly<PublicTrait>>>;
  generationRulesVersion: number;
  season: number;
  score: number;
  rarity: RarityId;
}>;
export type FighterState = Readonly<{
  side: Side;
  characterId: string;
  stats: Stats;
  maxHP: number;
  hp: number;
  guardActive: boolean;
  lastAction: Action | null;
}>;
export type Victory = Readonly<{ winnerSide: Side; victoryReason: VictoryReason }>;
export type FighterPair<T> = Readonly<{ hero: T; villain: T }>;

const sideSchema = z.enum(["HERO", "VILLAIN"]);
const actionSchema = z.enum(["ATTACK", "GUARD"]);
const victoryReasonSchema = z.enum([
  "KO",
  "HP_RATIO",
  "DURABILITY_TIE",
  "STRENGTH_TIE",
  "SPEED_TIE",
  "SIDE_TIE",
]);
const statSchema = z.number().int().min(1).max(100);
const statsSchema = z.strictObject({
  strength: statSchema,
  speed: statSchema,
  intelligence: statSchema,
  durability: statSchema,
  stamina: statSchema,
  luck: statSchema,
});
const characterIdSchema = z.string().regex(/^[0-9a-z]{12}$/);
const traitSchema = z.strictObject({
  optionId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  label: z.string().min(1),
  tier: z.enum(["common", "uncommon", "rare", "legendary"]),
});
const snapshotSchema = z
  .strictObject({
    side: sideSchema,
    characterId: characterIdSchema,
    name: z.string().min(1),
    playerName: z.string().min(2).max(24).nullable(),
    alignment: z.enum(["hero", "villain"]),
    originalAlignment: z.enum(["hero", "villain", "antihero"]).optional(),
    antiheroPath: z.enum(["save", "destroy"]).nullable().optional(),
    portraitUrl: z.string().nullable().optional(),
    stats: statsSchema,
    traits: z.strictObject({
      power: traitSchema,
      ability: traitSchema,
      weapon: traitSchema,
      companion: traitSchema,
    }),
    generationRulesVersion: z.number().int().positive(),
    season: z.number().int().positive(),
    score: z.number().int().min(6).max(680),
    rarity: z.enum(["common", "uncommon", "rare", "epic", "legendary"]),
  })
  .refine((s) => s.alignment === (s.side === "HERO" ? "hero" : "villain"), {
    message: "Alignment must match fighter side",
    path: ["alignment"],
  });
const inputSchema = z
  .strictObject({ hero: snapshotSchema, villain: snapshotSchema })
  .refine((p) => p.hero.side === "HERO" && p.villain.side === "VILLAIN", {
    message: "Expected Hero and Villain slots",
  })
  .refine((p) => p.hero.characterId !== p.villain.characterId, {
    message: "Fighters must be distinct",
  });

/** Validates and copies only snapshot data; live visibility is a Phase 2 responsibility. */
export function normalizeSnapshots(input: unknown): FighterPair<FighterSnapshot> {
  return inputSchema.parse(input);
}

const hpSchema = z.number().int().min(0).max(150);
const actionStateSchema = z.strictObject({
  hp: hpSchema,
  guardActive: z.boolean(),
  lastAction: actionSchema.nullable(),
});
const stateSchema = z
  .strictObject({
    side: sideSchema,
    characterId: characterIdSchema,
    stats: statsSchema,
    maxHP: z.number().int().min(101).max(150),
    hp: hpSchema,
    guardActive: z.boolean(),
    lastAction: actionSchema.nullable(),
  })
  .refine((s) => s.hp <= s.maxHP, { message: "HP exceeds maximum" });
const envelope = {
  sequence: z.number().int().min(1).max(61),
  round: z.number().int().min(1).max(20),
};

export const battleEventSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...envelope,
    type: z.literal("ROUND_STARTED"),
    payload: z.strictObject({
      order: z.tuple([sideSchema, sideSchema]).refine(([a, b]) => a !== b),
    }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("ATTACK_RESOLVED"),
    payload: z
      .strictObject({
        actorSide: sideSchema,
        targetSide: sideSchema,
        action: z.literal("ATTACK"),
        damage: z.number().int().min(1).max(26),
        hpLost: z.number().int().min(1).max(26),
        hpBefore: hpSchema,
        hpAfter: hpSchema,
        guardConsumed: z.boolean(),
        targetLastAction: actionSchema.nullable(),
      })
      .refine(
        (p) =>
          p.actorSide !== p.targetSide &&
          p.hpBefore - p.hpAfter === p.hpLost &&
          p.hpLost === Math.min(p.damage, p.hpBefore)
      ),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("GUARD_APPLIED"),
    payload: z
      .strictObject({
        actorSide: sideSchema,
        action: z.literal("GUARD"),
        damage: z.literal(0),
        before: actionStateSchema,
        after: actionStateSchema,
      })
      .refine(
        (p) =>
          p.before.hp > 0 &&
          p.before.hp === p.after.hp &&
          !p.before.guardActive &&
          p.after.guardActive &&
          p.after.lastAction === "GUARD"
      ),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("BATTLE_ENDED"),
    payload: z.strictObject({
      winnerSide: sideSchema,
      victoryReason: victoryReasonSchema,
      finalStates: z.strictObject({ hero: stateSchema, villain: stateSchema }),
    }),
  }),
]);
type DeepReadonly<T> = T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;
export type BattleEvent = DeepReadonly<z.infer<typeof battleEventSchema>>;
export type BattleResult = Victory &
  Readonly<{
    rulesVersion: "battle-v1";
    snapshots: FighterPair<FighterSnapshot>;
    finalStates: FighterPair<FighterState>;
    rounds: number;
    events: readonly BattleEvent[];
  }>;
