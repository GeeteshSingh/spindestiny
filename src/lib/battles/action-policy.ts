import type { Action, FighterState } from "./domain";
import { BATTLE_V1 } from "./rules-v1";

export function chooseAction(state: FighterState): Action {
  if (state.hp <= 0) throw new RangeError("A knocked-out fighter cannot act");
  return state.hp * 100 <= state.maxHP * BATTLE_V1.guardThresholdPercent &&
    !state.guardActive &&
    state.lastAction !== "GUARD"
    ? "GUARD"
    : "ATTACK";
}
