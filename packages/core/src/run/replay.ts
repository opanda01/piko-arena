import type { BalanceConfig, BotLineupEntry, SlotUnit } from "../data/types.js";
import type { ZoneRef } from "./economy.js";
import {
  buyFromRunShop,
  createRunState,
  hasAnyBoardUnit,
  MAX_ROUNDS,
  moveRunUnit,
  rerollRunShop,
  resolveRunRound,
  selectOpponentLineup,
  sellRunUnit,
  type RunState,
} from "./runState.js";

/**
 * Raise this when changed code makes the same moves end differently, or when a hero is added. The
 * server keeps the rules of every version it still accepts; other apps are told to update. Changed
 * numbers in data/balance.json do not need it: every run brings its own.
 */
export const RULES_VERSION = 1;

/** Far more than anyone needs, but it keeps the server from replaying endless lists. */
export const MAX_RUN_ACTIONS = 5000;

export interface RunOpponent {
  nickname: string;
  slots: (SlotUnit | null)[];
}

/** Everything that is settled before a run starts. The server decides it, the app plays it. */
export interface RunPlan {
  seed: number;
  /** Heroes the shop may offer. */
  units: string[];
  /** One opponent per round. */
  opponents: RunOpponent[];
  /** The balance the run is played with, so a later change cannot alter a run halfway through. */
  config: BalanceConfig;
}

/** What the player did, in order. Replaying it ends the same way as playing it. */
export type RunAction =
  | { type: "buy"; offer: number; to?: ZoneRef }
  | { type: "move"; from: ZoneRef; to: ZoneRef }
  | { type: "sell"; from: ZoneRef }
  | { type: "reroll" }
  | { type: "fight" };

/** A starter bot for every round. Without a trophy count the choice depends on the seed alone. */
export function pickBotOpponents(
  bots: readonly BotLineupEntry[],
  seed: number,
  trophies: number | null
): RunOpponent[] {
  return Array.from({ length: MAX_ROUNDS }, (_, i) => {
    const { nickname, slots } = selectOpponentLineup(bots, i + 1, trophies, seed);
    return { nickname, slots };
  });
}

const isRef = (ref: ZoneRef | undefined): ref is ZoneRef =>
  (ref?.zone === "board" || ref?.zone === "bench") && Number.isInteger(ref.index);

export function createPlannedRun(plan: RunPlan): RunState {
  return createRunState(plan.config, plan.seed, plan.units);
}

/** Returns false when the move is not possible. The list comes from a phone, so nothing is trusted. */
function applyRunAction(run: RunState, action: RunAction, { config, opponents }: RunPlan): boolean {
  switch (action?.type) {
    case "buy":
      return (
        Number.isInteger(action.offer) &&
        (action.to === undefined || isRef(action.to)) &&
        buyFromRunShop(run, action.offer, config, action.to).ok
      );
    case "move":
      return isRef(action.from) && isRef(action.to) && moveRunUnit(run, action.from, action.to);
    case "sell":
      return isRef(action.from) && sellRunUnit(run, action.from, config);
    case "reroll":
      return rerollRunShop(run, config);
    case "fight":
      if (run.status !== "shop" || !hasAnyBoardUnit(run)) return false;
      resolveRunRound(run, opponents[run.round - 1]!, config);
      return true;
    default:
      return false;
  }
}

/** Plays a run again from the player's moves. Returns null when one of them was not possible. */
export function replayRun(plan: RunPlan, actions: readonly RunAction[]): RunState | null {
  const run = createPlannedRun(plan);
  return actions.every((action) => applyRunAction(run, action, plan)) ? run : null;
}
