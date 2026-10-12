import type { PublicCharacter, SessionView, WheelId, WheelResult } from "@/lib/client/spin-api";
import { WHEEL_IDS } from "@/lib/client/spin-state";

export const results: Record<WheelId, WheelResult> = {
  alignment: { wheel: "alignment", kind: "alignment", alignment: "villain" },
  strength: { wheel: "strength", kind: "stat", value: 72, band: "strong" },
  speed: { wheel: "speed", kind: "stat", value: 58, band: "capable" },
  intelligence: { wheel: "intelligence", kind: "stat", value: 34, band: "ordinary" },
  durability: { wheel: "durability", kind: "stat", value: 88, band: "exceptional" },
  stamina: { wheel: "stamina", kind: "stat", value: 63, band: "strong" },
  luck: { wheel: "luck", kind: "stat", value: 9, band: "feeble" },
  power: { wheel: "power", kind: "trait", optionId: "stormcall", label: "Stormcall", tier: "rare" },
  ability: {
    wheel: "ability",
    kind: "trait",
    optionId: "night-sight",
    label: "Night sight",
    tier: "common",
  },
  weapon: {
    wheel: "weapon",
    kind: "trait",
    optionId: "tide-iron-glaive",
    label: "Tide-iron glaive",
    tier: "uncommon",
  },
  companion: {
    wheel: "companion",
    kind: "trait",
    optionId: "lantern-owl",
    label: "Lantern owl",
    tier: "common",
  },
};

export const character: PublicCharacter = {
  id: "0a1b2c3d4e5f",
  name: "Captain Ashveil the Unbending",
  playerName: "Test Player",
  alignment: "villain",
  antiheroPath: null,
  rarity: "uncommon",
  score: 338,
  statTotal: 324,
  traitBonus: 14,
  stats: { strength: 72, speed: 58, intelligence: 34, durability: 88, stamina: 63, luck: 9 },
  traits: {
    power: { optionId: "stormcall", label: "Stormcall", tier: "rare" },
    ability: { optionId: "night-sight", label: "Night sight", tier: "common" },
    weapon: { optionId: "tide-iron-glaive", label: "Tide-iron glaive", tier: "uncommon" },
    companion: { optionId: "lantern-owl", label: "Lantern owl", tier: "common" },
  },
  rulesVersion: 1,
  season: 1,
  createdAt: "2026-10-11T06:00:00.000Z",
  completedAt: "2026-10-11T06:05:00.000Z",
};

export const antiheroResult: WheelResult = {
  wheel: "alignment",
  kind: "alignment",
  alignment: "antihero",
};

export function sessionWith(
  revealed: readonly WheelId[],
  status: SessionView["status"] = "open",
  options: {
    pendingChoice?: boolean;
    character?: PublicCharacter;
    results?: Partial<Record<WheelId, WheelResult>>;
  } = {}
): SessionView {
  const resultFor = (id: WheelId) => options.results?.[id] ?? results[id];
  return {
    status,
    createdAt: "2026-10-11T06:00:00.000Z",
    expiresAt: "2026-10-18T06:00:00.000Z",
    rulesVersion: 1,
    revealedCount: revealed.length,
    totalWheels: 11,
    wheels: WHEEL_IDS.map((id) => ({
      id,
      kind: resultFor(id).kind,
      label: id,
      revealed: revealed.includes(id),
      ...(revealed.includes(id) ? { result: resultFor(id) } : {}),
    })),
    pendingChoice: options.pendingChoice ? "antihero_path" : null,
    ...(status === "completed" ? { character: options.character ?? character } : {}),
  };
}

/** A promise the test resolves explicitly. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}
