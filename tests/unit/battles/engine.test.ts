// @vitest-environment node
import { describe, expect, it } from "vitest";
import { simulateBattle } from "@/lib/battles/engine";
import { battleEventSchema, type BattleEvent } from "@/lib/battles/domain";
import { fighter, freezeDeep } from "../../helpers/battle-fixtures";

const pair = () => ({ hero: fighter("HERO"), villain: fighter("VILLAIN") });
const actions = (events: readonly BattleEvent[]) =>
  events.filter((e) => e.type === "ATTACK_RESOLVED" || e.type === "GUARD_APPLIED");

describe("battle-v1 simulation", () => {
  it("initializes HP itself and resolves the first literal attack", () => {
    const result = simulateBattle(pair());
    expect(result.rulesVersion).toBe("battle-v1");
    expect(result.events[0]).toMatchObject({
      sequence: 1,
      round: 1,
      type: "ROUND_STARTED",
      payload: { order: ["HERO", "VILLAIN"] },
    });
    expect(result.events[1]).toMatchObject({
      sequence: 2,
      round: 1,
      type: "ATTACK_RESOLVED",
      payload: {
        actorSide: "HERO",
        targetSide: "VILLAIN",
        action: "ATTACK",
        damage: 12,
        hpLost: 12,
        hpBefore: 125,
        hpAfter: 113,
        guardConsumed: false,
      },
    });
  });

  it("allows a faster Villain to act first", () => {
    const villain = fighter("VILLAIN", { stats: { ...fighter("VILLAIN").stats, speed: 100 } });
    expect(simulateBattle({ hero: fighter("HERO"), villain }).events[0]).toMatchObject({
      payload: { order: ["VILLAIN", "HERO"] },
    });
  });

  it("stops immediately on KO, clamps overkill and never gives the dead fighter a turn", () => {
    const result = simulateBattle({
      hero: fighter("HERO", {
        stats: {
          strength: 100,
          speed: 100,
          intelligence: 50,
          durability: 100,
          stamina: 50,
          luck: 50,
        },
      }),
      villain: fighter("VILLAIN", {
        stats: { strength: 1, speed: 1, intelligence: 50, durability: 1, stamina: 50, luck: 50 },
      }),
    });
    expect(result).toMatchObject({ winnerSide: "HERO", victoryReason: "KO", rounds: 5 });
    expect(result.finalStates.villain.hp).toBe(0);
    const lastAttack = result.events.at(-2)!;
    expect(lastAttack).toMatchObject({
      type: "ATTACK_RESOLVED",
      payload: { actorSide: "HERO", damage: 26, hpLost: 10, hpBefore: 10, hpAfter: 0 },
    });
    expect(result.events.at(-1)).toMatchObject({ type: "BATTLE_ENDED", round: 5 });
    expect(actions(result.events).filter((e) => e.round === 5)).toHaveLength(1);
  });

  it("consumes a guard once, preserves lastAction and does not guard on consecutive turns", () => {
    const result = simulateBattle(pair());
    const guards = result.events.filter((e) => e.type === "GUARD_APPLIED");
    expect(guards.length).toBeGreaterThan(0);
    for (const event of guards) {
      const nextHit = result.events.find(
        (e) =>
          e.sequence > event.sequence &&
          e.type === "ATTACK_RESOLVED" &&
          e.payload.targetSide === event.payload.actorSide
      );
      if (nextHit) expect(nextHit).toMatchObject({ payload: { guardConsumed: true, damage: 6 } });
      else
        expect(
          result.finalStates[event.payload.actorSide === "HERO" ? "hero" : "villain"].guardActive
        ).toBe(true);
      const nextAction = actions(result.events).find(
        (e) => e.sequence > event.sequence && e.payload.actorSide === event.payload.actorSide
      );
      if (nextAction) expect(nextAction.type).toBe("ATTACK_RESOLVED");
      expect(event.payload).toMatchObject({
        damage: 0,
        before: { guardActive: false },
        after: { guardActive: true, lastAction: "GUARD" },
      });
    }
  });

  it("ends at round 20, uses a stable side tie, and emits at most 61 events", () => {
    const low = {
      strength: 1,
      speed: 50,
      intelligence: 50,
      durability: 100,
      stamina: 50,
      luck: 50,
    };
    const result = simulateBattle({
      hero: fighter("HERO", { stats: low }),
      villain: fighter("VILLAIN", { stats: low }),
    });
    expect(result).toMatchObject({ rounds: 20, winnerSide: "HERO", victoryReason: "SIDE_TIE" });
    expect(result.finalStates.hero.hp).toBe(130);
    expect(result.finalStates.villain.hp).toBe(130);
    expect(result.events).toHaveLength(61);
  });

  it("replays every HP and guard change from typed events to the saved final states", () => {
    const result = simulateBattle(pair());
    const hp = { HERO: 125, VILLAIN: 125 };
    const guard = { HERO: false, VILLAIN: false };
    const last = { HERO: null, VILLAIN: null } as Record<
      "HERO" | "VILLAIN",
      "ATTACK" | "GUARD" | null
    >;
    result.events.forEach((event, index) => {
      expect(event.sequence).toBe(index + 1);
      expect(battleEventSchema.safeParse(event).success).toBe(true);
      if (event.type === "ATTACK_RESOLVED") {
        const p = event.payload;
        expect(hp[p.actorSide]).toBeGreaterThan(0);
        expect(p.hpBefore).toBe(hp[p.targetSide]);
        expect(p.hpLost).toBe(p.hpBefore - p.hpAfter);
        expect(p.guardConsumed).toBe(guard[p.targetSide]);
        expect(p.targetLastAction).toBe(last[p.targetSide]);
        hp[p.targetSide] = p.hpAfter;
        guard[p.targetSide] = false;
        last[p.actorSide] = "ATTACK";
      } else if (event.type === "GUARD_APPLIED") {
        const p = event.payload;
        expect(hp[p.actorSide]).toBeGreaterThan(0);
        expect(p.before).toEqual({
          hp: hp[p.actorSide],
          guardActive: guard[p.actorSide],
          lastAction: last[p.actorSide],
        });
        guard[p.actorSide] = true;
        last[p.actorSide] = "GUARD";
      }
    });
    for (const [key, side] of [
      ["hero", "HERO"],
      ["villain", "VILLAIN"],
    ] as const) {
      expect(result.finalStates[key]).toMatchObject({
        hp: hp[side],
        guardActive: guard[side],
        lastAction: last[side],
      });
    }
    expect(result.events.filter((e) => e.type === "BATTLE_ENDED")).toHaveLength(1);
  });

  it("returns byte-identical normalized output regardless of input property insertion order", () => {
    const input = pair();
    const reverse = (obj: object) => Object.fromEntries(Object.entries(obj).reverse());
    const shuffled = {
      villain: {
        ...reverse(input.villain),
        stats: reverse(input.villain.stats),
        traits: reverse(input.villain.traits),
      },
      hero: reverse(input.hero),
    };
    expect(JSON.stringify(simulateBattle(shuffled))).toBe(JSON.stringify(simulateBattle(input)));
    expect(JSON.stringify(simulateBattle(input))).toBe(JSON.stringify(simulateBattle(input)));
  });

  it("copies snapshots and leaves deeply frozen inputs unchanged", () => {
    const input = freezeDeep(pair());
    const before = JSON.stringify(input);
    const result = simulateBattle(input);
    expect(JSON.stringify(input)).toBe(before);
    expect(result.snapshots.hero).not.toBe(input.hero);
    expect(result.snapshots.hero.stats).not.toBe(input.hero.stats);
    expect(result.snapshots.hero.traits.power).not.toBe(input.hero.traits.power);
  });

  it("ignores display metadata, traits and inactive stats mechanically", () => {
    const input = pair();
    const changed = fighter("HERO", {
      name: "Another name",
      playerName: "Player",
      generationRulesVersion: 2,
      season: 9,
      score: 680,
      rarity: "legendary",
      stats: { ...input.hero.stats, intelligence: 100, stamina: 1, luck: 100 },
      traits: {
        ...input.hero.traits,
        power: { optionId: "time-stutter", label: "Time stutter", tier: "legendary" },
      },
    });
    const a = simulateBattle(input),
      b = simulateBattle({ hero: changed, villain: input.villain });
    expect(b.winnerSide).toBe(a.winnerSide);
    expect(b.victoryReason).toBe(a.victoryReason);
    expect(b.events.filter((e) => e.type !== "BATTLE_ENDED")).toEqual(
      a.events.filter((e) => e.type !== "BATTLE_ENDED")
    );
    expect(b.finalStates.hero.hp).toBe(a.finalStates.hero.hp);
  });
});

describe("snapshot boundary validation", () => {
  it("accepts public player names measured in Unicode code points", () => {
    const playerName = String.fromCodePoint(0x10400).repeat(24);
    const input = pair();
    expect(
      simulateBattle({ ...input, hero: { ...input.hero, playerName } }).snapshots.hero.playerName
    ).toBe(playerName);
  });
  it.each([0, 101, 1.5, Number.NaN, Infinity, "50", null, undefined])(
    "rejects invalid stat %s",
    (strength) => {
      const input = pair();
      expect(() =>
        simulateBattle({
          ...input,
          hero: { ...input.hero, stats: { ...input.hero.stats, strength } },
        })
      ).toThrow();
    }
  );
  it.each([
    { characterId: "bad" },
    { side: "VILLAIN" },
    { alignment: "antihero" },
    { alignment: "villain" },
    { name: "" },
    { traits: {} },
    { generationRulesVersion: 0 },
    { season: 0 },
    { hp: 1 },
    { guardActive: true },
  ])("rejects malformed or caller-controlled snapshot %j", (patch) => {
    const input = pair();
    expect(() => simulateBattle({ ...input, hero: { ...input.hero, ...patch } })).toThrow();
  });
  it("rejects self battles", () => {
    const input = pair();
    expect(() =>
      simulateBattle({
        ...input,
        villain: { ...input.villain, characterId: input.hero.characterId },
      })
    ).toThrow();
  });
  it("rejects missing fighters and unsupported top-level controls", () => {
    expect(() => simulateBattle({ hero: fighter("HERO") })).toThrow();
    expect(() => simulateBattle({ ...pair(), winnerSide: "VILLAIN" })).toThrow();
    expect(() => simulateBattle({ ...pair(), maxRounds: 1 })).toThrow();
  });
  it("rejects malformed event payloads and timestamps", () => {
    const event = simulateBattle(pair()).events[1]!;
    expect(battleEventSchema.safeParse({ ...event, sequence: 0 }).success).toBe(false);
    expect(battleEventSchema.safeParse({ ...event, timestamp: 1 }).success).toBe(false);
    expect(
      battleEventSchema.safeParse({ ...event, payload: { ...event.payload, damage: -1 } }).success
    ).toBe(false);
  });
});
