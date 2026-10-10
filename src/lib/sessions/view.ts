import type { Character, GenerationSession } from "@prisma/client";
import {
  describeTrait,
  toPublicCharacter,
  traitOptionId,
  type PublicCharacter,
} from "@/lib/characters/public-view";
import { fromDbAlignment } from "@/lib/characters/alignment";
import type {
  AlignmentId,
  GameRules,
  StatId,
  TierId,
  TraitWheelId,
} from "@/lib/generation/rules-schema";
import { wheels as wheelLabels } from "@/config/wheels";

export type WheelId = "alignment" | StatId | TraitWheelId;
export type WheelKind = "alignment" | "stat" | "trait";

export type WheelResult =
  | { wheel: "alignment"; kind: "alignment"; alignment: AlignmentId }
  | { wheel: StatId; kind: "stat"; value: number; band: string }
  | { wheel: TraitWheelId; kind: "trait"; optionId: string; label: string; tier: TierId };

export type SessionView = {
  status: "open" | "completed" | "expired";
  createdAt: string;
  expiresAt: string;
  rulesVersion: number;
  revealedCount: number;
  totalWheels: number;
  wheels: {
    id: WheelId;
    kind: WheelKind;
    label: string;
    revealed: boolean;
    result?: WheelResult;
  }[];
  /**
   * "antihero_path" once every wheel is revealed and the alignment is Antihero but no
   * path has been chosen yet; the character completes only after that choice (ADR-026).
   */
  pendingChoice: "antihero_path" | null;
  /** Only present once the character is completed. */
  character?: PublicCharacter;
};

/** Canonical wheel order: alignment, the six stats, the four trait wheels. */
export function allWheelIds(rules: GameRules): WheelId[] {
  return ["alignment", ...rules.stats, ...rules.traitWheels.map((w) => w.id)];
}

/**
 * Reveal order (ADR-026): the six stats, the four trait wheels, then alignment last.
 * Enforced by the server for rules v2 sessions; the client always follows it.
 */
export function revealOrder(rules: GameRules): WheelId[] {
  return [...rules.stats, ...rules.traitWheels.map((w) => w.id), "alignment"];
}

/** Every wheel revealed, Antihero, no path yet: completion waits for the player's choice. */
export function awaitingChoice(rules: GameRules, revealed: string[], character: Character) {
  return (
    character.alignment === "ANTIHERO" &&
    character.antiheroPath === null &&
    allWheelIds(rules).every((id) => revealed.includes(id))
  );
}

function kindOf(rules: GameRules, wheel: WheelId): WheelKind {
  if (wheel === "alignment") return "alignment";
  return (rules.stats as readonly string[]).includes(wheel) ? "stat" : "trait";
}

const labels = new Map(wheelLabels.map((w) => [w.id, w.label]));

export function wheelResult(rules: GameRules, character: Character, wheel: WheelId): WheelResult {
  const kind = kindOf(rules, wheel);
  if (kind === "alignment") {
    return {
      wheel: "alignment",
      kind,
      alignment: fromDbAlignment(character.alignment),
    };
  }
  if (kind === "stat") {
    const stat = wheel as StatId;
    const value = character[stat];
    const band = rules.statBands.find((b) => value >= b.min && value <= b.max)!;
    return { wheel: stat, kind, value, band: band.id };
  }
  const traitWheel = wheel as TraitWheelId;
  return {
    wheel: traitWheel,
    kind: "trait",
    ...describeTrait(rules, traitWheel, traitOptionId(character, traitWheel)),
  };
}

/** Builds what the visitor may see: revealed wheels only; the character once completed. */
export function toSessionView(
  rules: GameRules,
  session: GenerationSession,
  character: Character
): SessionView {
  const revealed = new Set(session.revealed);
  const ids = allWheelIds(rules);
  const completed = session.status === "COMPLETED";
  return {
    status: completed ? "completed" : session.status === "EXPIRED" ? "expired" : "open",
    createdAt: session.createdAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    rulesVersion: character.rulesVersion,
    revealedCount: ids.filter((id) => revealed.has(id)).length,
    totalWheels: ids.length,
    wheels: ids.map((id) => ({
      id,
      kind: kindOf(rules, id),
      label: id === "alignment" ? "Alignment" : (labels.get(id) ?? id),
      revealed: revealed.has(id),
      ...(revealed.has(id) ? { result: wheelResult(rules, character, id) } : {}),
    })),
    pendingChoice:
      !completed && awaitingChoice(rules, session.revealed, character) ? "antihero_path" : null,
    ...(completed ? { character: toPublicCharacter(rules, character) } : {}),
  };
}
