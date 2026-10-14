import {
  normalizeSnapshots,
  type BattleEvent,
  type BattleResult,
  type FighterSnapshot,
  type FighterState,
  type Side,
} from "./domain";
import { chooseAction } from "./action-policy";
import { attackDamage, BATTLE_V1, initiative, maxHealth, resolveVictory } from "./rules-v1";

function initialState(snapshot: FighterSnapshot): FighterState {
  const hp = maxHealth(snapshot.stats.durability);
  return {
    side: snapshot.side,
    characterId: snapshot.characterId,
    stats: snapshot.stats,
    maxHP: hp,
    hp,
    guardActive: false,
    lastAction: null,
  };
}

/** Pure, bounded and authoritative. Callers supply snapshots, never initial combat state. */
export function simulateBattle(input: unknown): BattleResult {
  const snapshots = normalizeSnapshots(input);
  const states: Record<Side, FighterState> = {
    HERO: initialState(snapshots.hero),
    VILLAIN: initialState(snapshots.villain),
  };
  const events: BattleEvent[] = [];
  let round = 1;
  for (; round <= BATTLE_V1.maxRounds; round++) {
    const order = initiative(states.HERO, states.VILLAIN);
    events.push({ sequence: events.length + 1, round, type: "ROUND_STARTED", payload: { order } });
    for (const side of order) {
      const actor = states[side];
      const targetSide = side === "HERO" ? "VILLAIN" : "HERO";
      const target = states[targetSide];
      if (actor.hp <= 0 || target.hp <= 0) break;
      const action = chooseAction(actor);
      if (action === "GUARD") {
        states[side] = { ...actor, guardActive: true, lastAction: action };
        events.push({
          sequence: events.length + 1,
          round,
          type: "GUARD_APPLIED",
          payload: {
            actorSide: side,
            action,
            damage: 0,
            before: { hp: actor.hp, guardActive: actor.guardActive, lastAction: actor.lastAction },
            after: { hp: actor.hp, guardActive: true, lastAction: action },
          },
        });
      } else {
        const damage = attackDamage(
          actor.stats.strength,
          target.stats.durability,
          target.guardActive
        );
        const hpAfter = Math.max(0, target.hp - damage);
        states[side] = { ...actor, lastAction: action };
        states[targetSide] = { ...target, hp: hpAfter, guardActive: false };
        events.push({
          sequence: events.length + 1,
          round,
          type: "ATTACK_RESOLVED",
          payload: {
            actorSide: side,
            targetSide,
            action,
            damage,
            hpLost: target.hp - hpAfter,
            hpBefore: target.hp,
            hpAfter,
            guardConsumed: target.guardActive,
            targetLastAction: target.lastAction,
          },
        });
      }
      if (states.HERO.hp === 0 || states.VILLAIN.hp === 0) break;
    }
    if (states.HERO.hp === 0 || states.VILLAIN.hp === 0 || round === BATTLE_V1.maxRounds) break;
  }
  const finalStates = { hero: states.HERO, villain: states.VILLAIN };
  const victory = resolveVictory(states.HERO, states.VILLAIN);
  events.push({
    sequence: events.length + 1,
    round,
    type: "BATTLE_ENDED",
    payload: { ...victory, finalStates },
  });
  return {
    rulesVersion: BATTLE_V1.rulesVersion,
    snapshots,
    finalStates,
    rounds: round,
    ...victory,
    events,
  };
}
